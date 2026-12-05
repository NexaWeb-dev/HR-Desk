import { describe, expect, it } from 'vitest';
import { calculatePayroll, PAYROLL_STATE, roundDiv, toPaise } from './salaryCalculator.js';
import { datesInMonth } from './dateHelpers.js';

const emp = (salary, joining = '2020-01-01', end = null) => ({ monthly_salary: salary, joining_date: joining, employment_end_date: end });

/** Build attendance for a month from a list like [['present', 28], ['absent', 2]] */
function month(year, m, plan, startDay = 1) {
  const dates = datesInMonth(year, m).slice(startDay - 1);
  const rows = [];
  let i = 0;
  for (const [status, n, leave_pay_status] of plan) {
    for (let k = 0; k < n; k += 1) {
      rows.push({ attendance_date: dates[i], status, leave_pay_status: status === 'leave' ? (leave_pay_status ?? 'pending') : null });
      i += 1;
    }
  }
  return rows;
}

describe('money helpers', () => {
  it('parses amounts to paise without float drift', () => {
    expect(toPaise('10000.00')).toBe(1000000);
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise('1,23,456.785')).toBe(12345679);
    expect(() => toPaise('abc')).toThrow();
  });
  it('rounds half away from zero', () => {
    expect(roundDiv(5, 2)).toBe(3);
    expect(roundDiv(-5, 2)).toBe(-3);
    expect(roundDiv(2000000, 3)).toBe(666667); // ₹6,666.67
  });
});

describe('fixed 30-day payroll (spec tests)', () => {
  it('TEST 1: Rohit ₹10,000, 28 present + 2 absent → ₹9,333.33', () => {
    const r = calculatePayroll({ employee: emp('10000.00'), year: 2026, month: 11, attendance: month(2026, 11, [['present', 28], ['absent', 2]]) });
    expect(r.unpaid_deduction).toBe(666.67);
    expect(r.net_salary).toBe(9333.33);
    expect(r.status).toBe(PAYROLL_STATE.READY);
    expect(r.daily_salary).toBe(333.333333);
  });

  it('TEST 2: Sahil ₹15,000, 29 present + 1 half day → ₹14,750.00', () => {
    const r = calculatePayroll({ employee: emp(15000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 29], ['half_day', 1]]) });
    expect(r.half_day_deduction).toBe(250);
    expect(r.net_salary).toBe(14750);
  });

  it('TEST 3: Priya ₹12,000, 28 present + 2 leave → pending policy, no deduction', () => {
    const r = calculatePayroll({ employee: emp(12000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 28], ['leave', 2]]) });
    expect(r.status).toBe(PAYROLL_STATE.LEAVE_PENDING);
    expect(r.pending_leave_days).toBe(2);
    expect(r.net_salary).toBe(12000);
  });

  it('resolved leave: unpaid deducts, paid does not', () => {
    const unpaid = calculatePayroll({ employee: emp(12000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 28], ['leave', 2, 'unpaid']]) });
    expect(unpaid.net_salary).toBe(11200);
    const paid = calculatePayroll({ employee: emp(12000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 28], ['leave', 2, 'paid']]) });
    expect(paid.net_salary).toBe(12000);
    expect(paid.status).toBe(PAYROLL_STATE.READY);
  });
});

describe('periods and edge cases', () => {
  it('a full 31-day month pays the full salary', () => {
    const r = calculatePayroll({ employee: emp(31000), year: 2026, month: 12, attendance: month(2026, 12, [['present', 26], ['weekly_off', 5]]) });
    expect(r.net_salary).toBe(31000);
  });

  it('a full February pays the full salary', () => {
    const r = calculatePayroll({ employee: emp(28000), year: 2026, month: 2, attendance: month(2026, 2, [['present', 24], ['weekly_off', 4]]) });
    expect(r.net_salary).toBe(28000);
  });

  it('joiner on the 16th of November is paid 15/30', () => {
    const r = calculatePayroll({ employee: emp(30000, '2026-11-16'), year: 2026, month: 11, attendance: month(2026, 11, [['present', 15]], 16) });
    expect(r.eligible_days).toBe(15);
    expect(r.net_salary).toBe(15000);
  });

  it('joiner on the 15th of February is paid 14/30', () => {
    const r = calculatePayroll({ employee: emp(28000, '2026-02-15'), year: 2026, month: 2, attendance: month(2026, 2, [['present', 14]], 15) });
    expect(r.net_salary).toBe(13066.67);
  });

  it('joiner on the 2nd of a 31-day month is capped at 30 days', () => {
    const r = calculatePayroll({ employee: emp(30000, '2026-12-02'), year: 2026, month: 12, attendance: month(2026, 12, [['present', 30]], 2) });
    expect(r.net_salary).toBe(30000);
  });

  it('leaver on the 10th is paid 10/30 and not eligible next month', () => {
    const r = calculatePayroll({ employee: emp(9000, '2020-01-01', '2026-11-10'), year: 2026, month: 11, attendance: month(2026, 11, [['present', 10]]) });
    expect(r.net_salary).toBe(3000);
    expect(calculatePayroll({ employee: emp(9000, '2020-01-01', '2026-11-10'), year: 2026, month: 12 }).eligible).toBe(false);
  });

  it('missing attendance is never assumed', () => {
    const r = calculatePayroll({ employee: emp(8000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 20]]) });
    expect(r.status).toBe(PAYROLL_STATE.INCOMPLETE);
    expect(r.missing_days).toBe(10);
  });

  it('ignores records outside the employment period', () => {
    const rows = month(2026, 11, [['absent', 30]]);
    const r = calculatePayroll({ employee: emp(30000, '2026-11-21'), year: 2026, month: 11, attendance: rows });
    expect(r.absent_days).toBe(10);
  });

  it('allowances and other deductions are applied after attendance deductions', () => {
    const r = calculatePayroll({
      employee: emp(15000), year: 2026, month: 11,
      attendance: month(2026, 11, [['present', 30]]),
      adjustment: { allowances: '500', other_deductions: '100' }
    });
    expect(r.net_salary).toBe(15400);
    expect(r.deductions).toBe(100);
  });

  it('flags a negative net salary', () => {
    const r = calculatePayroll({ employee: emp(1000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 30]]), adjustment: { other_deductions: 2000 } });
    expect(r.status).toBe(PAYROLL_STATE.NEGATIVE);
  });

  it('salary till date: ₹13,000 with 10 days marked (incl. a Sunday) = ₹4,333.33', () => {
    const rows = month(2026, 12, [['present', 6], ['weekly_off', 1], ['present', 3]]);
    const r = calculatePayroll({ employee: emp(13000), year: 2026, month: 12, attendance: rows });
    expect(r.earned_days).toBe(10);
    expect(r.earned_to_date).toBe(4333.33);
    const r11 = calculatePayroll({ employee: emp(13000), year: 2026, month: 12, attendance: month(2026, 12, [['present', 6], ['weekly_off', 1], ['present', 4]]) });
    expect(r11.earned_to_date).toBe(4766.67);
  });

  it('salary till date: absent and unpaid/pending leave add nothing, half day adds half, paid leave and holidays add a day', () => {
    const r = calculatePayroll({ employee: emp(13000), year: 2026, month: 12,
      attendance: month(2026, 12, [['present', 5], ['absent', 1], ['half_day', 1], ['leave', 1, 'pending'], ['leave', 1, 'unpaid'], ['leave', 1, 'paid'], ['holiday', 1]]) });
    expect(r.earned_days).toBe(7.5); // 5 present + ½ + 1 paid leave + 1 holiday
    expect(r.earned_to_date).toBe(3250);
  });

  it('salary till date never exceeds the monthly salary, and equals the earned salary once the month is fully marked', () => {
    const dec = calculatePayroll({ employee: emp(13000), year: 2026, month: 12, attendance: month(2026, 12, [['present', 31]]) });
    expect(dec.earned_to_date).toBe(13000);
    const feb = calculatePayroll({ employee: emp(13000), year: 2026, month: 2, attendance: month(2026, 2, [['present', 28]]) });
    expect(feb.earned_to_date).toBe(13000);
    const nov = calculatePayroll({ employee: emp(10000), year: 2026, month: 11, attendance: month(2026, 11, [['present', 28], ['absent', 2]]) });
    expect(nov.earned_to_date).toBe(nov.net_salary);
  });

  it('salary till date for a mid-month joiner counts only their days', () => {
    const r = calculatePayroll({ employee: emp(30000, '2026-12-16'), year: 2026, month: 12, attendance: month(2026, 12, [['present', 5]], 16) });
    expect(r.earned_to_date).toBe(5000);
  });

  it('awkward salaries round correctly', () => {
    const r = calculatePayroll({ employee: emp('12345.67'), year: 2026, month: 11, attendance: month(2026, 11, [['present', 27], ['absent', 1], ['half_day', 2]]) });
    // 12345.67/30 = 411.522333… → 411.52 ; 2 half days = 12345.67*2/60 = 411.522333… → 411.52
    expect(r.unpaid_deduction).toBe(411.52);
    expect(r.half_day_deduction).toBe(411.52);
    expect(r.net_salary).toBe(11522.63);
  });
});
