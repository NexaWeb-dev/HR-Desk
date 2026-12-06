import { describe, expect, it } from 'vitest';
import { calculatePeriodSalary, splitByMonth } from './periodSalary.js';
import { shiftDate } from './dateHelpers.js';

const emp = (salary, joining = '2020-01-01', end = null) => ({ monthly_salary: salary, joining_date: joining, employment_end_date: end });

/** One row per day from `from` to `to`, all with the same status. */
function days(from, to, status, leave_pay_status = null) {
  const rows = [];
  for (let d = from; d <= to; d = shiftDate(d, 1)) rows.push({ attendance_date: d, status, leave_pay_status: status === 'leave' ? (leave_pay_status ?? 'pending') : null });
  return rows;
}
const TODAY = '2026-12-06';

describe('splitByMonth', () => {
  it('splits a range at month boundaries', () => {
    expect(splitByMonth('2026-06-13', '2026-08-23')).toEqual([
      { year: 2026, month: 6, from: '2026-06-13', to: '2026-06-30' },
      { year: 2026, month: 7, from: '2026-07-01', to: '2026-07-31' },
      { year: 2026, month: 8, from: '2026-08-01', to: '2026-08-23' }
    ]);
    expect(splitByMonth('2026-10-03', '2026-10-22')).toHaveLength(1);
  });
});

describe('salary for a date range', () => {
  it('13 June – 23 August, every day paid: 18 days + full July + 23 days', () => {
    const r = calculatePeriodSalary({ employee: emp('30000.00'), from: '2026-06-13', to: '2026-08-23', attendance: days('2026-06-13', '2026-08-23', 'present'), today: TODAY });
    expect(r.months.map((m) => m.earned)).toEqual([18000, 30000, 23000]);
    expect(r.earned).toBe(71000);
    expect(r.full_pay).toBe(71000);
    expect(r.not_paid).toBe(0);
    expect(r.counts.present).toBe(72);
    expect(r.months[1].whole_month).toBe(true);
  });

  it('3 – 22 October with absences, half days, weekly offs and a holiday', () => {
    const att = [
      ...days('2026-10-03', '2026-10-10', 'present'),   // 8
      ...days('2026-10-11', '2026-10-11', 'weekly_off'), // 1
      ...days('2026-10-12', '2026-10-13', 'absent'),     // 2
      ...days('2026-10-14', '2026-10-14', 'half_day'),   // 1
      ...days('2026-10-15', '2026-10-15', 'holiday'),    // 1
      ...days('2026-10-16', '2026-10-22', 'present')     // 7
    ];
    const r = calculatePeriodSalary({ employee: emp('30000.00'), from: '2026-10-03', to: '2026-10-22', attendance: att, today: TODAY });
    expect(r.counts).toMatchObject({ present: 15, absent: 2, half_day: 1, weekly_off: 1, holiday: 1, unmarked: 0 });
    expect(r.paid_days).toBe(17.5);          // 15 + 1 + 1 + 0.5
    expect(r.earned).toBe(17500);            // ₹1,000 a day
    expect(r.full_pay).toBe(20000);          // 20 days
    expect(r.not_paid).toBe(2500);
  });

  it('a whole month matches monthly payroll (Rohit: 28 present + 2 absent → ₹9,333.33)', () => {
    const att = [...days('2026-11-01', '2026-11-28', 'present'), ...days('2026-11-29', '2026-11-30', 'absent')];
    const r = calculatePeriodSalary({ employee: emp('10000.00'), from: '2026-11-01', to: '2026-11-30', attendance: att, today: TODAY });
    expect(r.earned).toBe(9333.33);
    expect(r.full_pay).toBe(10000);
    expect(r.not_paid).toBe(666.67);
  });

  it('a whole February pays the full salary, like monthly payroll', () => {
    const r = calculatePeriodSalary({ employee: emp('30000.00'), from: '2026-02-01', to: '2026-02-28', attendance: days('2026-02-01', '2026-02-28', 'present'), today: TODAY });
    expect(r.earned).toBe(30000);
  });

  it('pending or unpaid leave and unmarked days pay nothing; paid leave pays', () => {
    const att = [
      ...days('2026-10-01', '2026-10-02', 'leave', 'pending'),
      ...days('2026-10-03', '2026-10-03', 'leave', 'unpaid'),
      ...days('2026-10-04', '2026-10-04', 'leave', 'paid')
      // 5 – 10 October left unmarked
    ];
    const r = calculatePeriodSalary({ employee: emp('30000.00'), from: '2026-10-01', to: '2026-10-10', attendance: att, today: TODAY });
    expect(r.counts).toMatchObject({ leave: 4, pending_leave: 2, unpaid_leave: 1, paid_leave: 1, unmarked: 6 });
    expect(r.earned).toBe(1000);
    expect(r.full_pay).toBe(10000);
  });

  it('does not count days before joining, after leaving or in the future', () => {
    const e = emp('30000.00', '2026-11-20', null);
    const r = calculatePeriodSalary({ employee: e, from: '2026-11-01', to: '2026-12-31', attendance: days('2026-11-20', '2026-12-06', 'present'), today: TODAY });
    expect(r.count_from).toBe('2026-11-20');
    expect(r.count_to).toBe(TODAY);
    expect(r.counted_days).toBe(17);
    expect(r.not_counted_days).toBe(61 - 17);
    expect(r.earned).toBe(17000);

    const left = calculatePeriodSalary({ employee: emp('30000.00', '2020-01-01', '2026-06-10'), from: '2026-07-01', to: '2026-07-31', attendance: [], today: TODAY });
    expect(left.counted_days).toBe(0);
    expect(left.earned).toBe(0);
  });

  it('lists every day with its status and whether it was paid', () => {
    const att = [
      { attendance_date: '2026-10-05', status: 'present', remarks: 'On time' },
      { attendance_date: '2026-10-06', status: 'half_day' },
      { attendance_date: '2026-10-07', status: 'leave', leave_pay_status: 'pending' },
      { attendance_date: '2026-10-08', status: 'leave', leave_pay_status: 'paid' },
      { attendance_date: '2026-10-09', status: 'absent' }
    ];
    const r = calculatePeriodSalary({ employee: emp('30000.00', '2026-10-05'), from: '2026-10-04', to: '2026-10-10', attendance: att, today: TODAY });
    expect(r.days.map((d) => [d.date.slice(8), d.status, d.pay, d.reason])).toEqual([
      ['04', null, 'none', 'before_joining'],
      ['05', 'present', 'full', null],
      ['06', 'half_day', 'half', null],
      ['07', 'leave', 'none', null],
      ['08', 'leave', 'full', null],
      ['09', 'absent', 'none', null],
      ['10', null, 'none', null]          // employed but not marked
    ]);
    expect(r.days[1].remarks).toBe('On time');
    expect(r.days[3].leave_pay_status).toBe('pending');
  });

  it('rejects a reversed range', () => {
    expect(() => calculatePeriodSalary({ employee: emp('1000'), from: '2026-10-10', to: '2026-10-01', today: TODAY })).toThrow();
  });
});
