/**
 * Payroll calculation, fixed 30-day method.
 *
 * Mirrors public.calculate_payroll() in the database exactly. The database
 * version is authoritative (it is what finalisation stores); this one powers
 * the instant preview while HR reviews and adjusts.
 *
 *   daily salary        = monthly salary / 30
 *   full month employed → payable base = monthly salary
 *   partial month       → payable base = monthly salary × min(days employed, 30) / 30
 *   unpaid deduction    = (absent days + unpaid leave days) × monthly / 30
 *   half-day deduction  = half days × monthly / 60   (half a day's pay)
 *   net                 = payable base − unpaid − half-day + allowances − other deductions
 *
 * Every money figure is rounded to 2 decimals, half away from zero.
 * All arithmetic is done in whole paise (integers) to avoid floating-point error.
 */
import { daysBetween, maxISO, minISO, monthBounds } from './dateHelpers.js';

export const STATUS = {
  PRESENT: 'present',
  ABSENT: 'absent',
  LEAVE: 'leave',
  HALF_DAY: 'half_day',
  WEEKLY_OFF: 'weekly_off',
  HOLIDAY: 'holiday'
};

export const PAYROLL_STATE = {
  NOT_ELIGIBLE: 'not_eligible',
  INCOMPLETE: 'incomplete',
  LEAVE_PENDING: 'leave_pending',
  NEGATIVE: 'negative',
  READY: 'ready'
};

/** Parse a money value ("10000.00", 10000, "1,000") into integer paise without float drift. */
export function toPaise(value) {
  if (value === null || value === undefined || value === '') return 0;
  const s = String(value).replace(/,/g, '').trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error(`Invalid amount: ${value}`);
  const negative = s.startsWith('-');
  const [whole, frac = ''] = s.replace('-', '').split('.');
  // round to 2 decimals, half away from zero
  const padded = (frac + '000').slice(0, 3);
  let paise = Number(whole) * 100 + Number(padded.slice(0, 2));
  if (Number(padded[2]) >= 5) paise += 1;
  return negative ? -paise : paise;
}

export const fromPaise = (p) => p / 100;

/** Integer division rounded half away from zero. */
export function roundDiv(numerator, denominator) {
  if (denominator <= 0) throw new Error('Denominator must be positive');
  const sign = numerator < 0 ? -1 : 1;
  const n = Math.abs(numerator);
  return sign * Math.floor((2 * n + denominator) / (2 * denominator));
}

/**
 * @param {object}   p
 * @param {object}   p.employee      { monthly_salary, joining_date, employment_end_date }
 * @param {number}   p.year
 * @param {number}   p.month         1–12
 * @param {object[]} p.attendance    rows { attendance_date, status, leave_pay_status }
 * @param {object}   [p.adjustment]  { allowances, other_deductions }
 * @param {number}   [p.divisor=30]
 */
export function calculatePayroll({ employee, year, month, attendance = [], adjustment = null, divisor = 30 }) {
  const { start: mStart, end: mEnd } = monthBounds(year, month);
  const periodStart = maxISO(mStart, employee.joining_date);
  const periodEnd = minISO(mEnd, employee.employment_end_date || mEnd);

  if (periodStart > periodEnd) {
    return { eligible: false, status: PAYROLL_STATE.NOT_ELIGIBLE };
  }

  const eligibleDays = daysBetween(periodStart, periodEnd);
  const fullMonth = periodStart === mStart && periodEnd === mEnd;

  const counts = { present: 0, absent: 0, half: 0, leave: 0, leavePaid: 0, leaveUnpaid: 0, leavePending: 0, weeklyOff: 0, holiday: 0, recorded: 0 };
  for (const r of attendance) {
    if (r.attendance_date < periodStart || r.attendance_date > periodEnd) continue;
    counts.recorded += 1;
    switch (r.status) {
      case STATUS.PRESENT: counts.present += 1; break;
      case STATUS.ABSENT: counts.absent += 1; break;
      case STATUS.HALF_DAY: counts.half += 1; break;
      case STATUS.WEEKLY_OFF: counts.weeklyOff += 1; break;
      case STATUS.HOLIDAY: counts.holiday += 1; break;
      case STATUS.LEAVE:
        counts.leave += 1;
        if (r.leave_pay_status === 'paid') counts.leavePaid += 1;
        else if (r.leave_pay_status === 'unpaid') counts.leaveUnpaid += 1;
        else counts.leavePending += 1;
        break;
      default: break;
    }
  }

  // Divisor in hundredths keeps everything integral even for e.g. 26.5
  const div100 = Math.round(Number(divisor) * 100);
  const salary = toPaise(employee.monthly_salary);
  const allowances = toPaise(adjustment?.allowances ?? 0);
  const otherDeductions = toPaise(adjustment?.other_deductions ?? 0);

  const payableDays = Math.min(eligibleDays, Number(divisor));
  const payableBase = fullMonth ? salary : roundDiv(salary * payableDays * 100, div100);
  const unpaidDays = counts.absent + counts.leaveUnpaid;
  const unpaidDeduction = roundDiv(salary * unpaidDays * 100, div100);
  const halfDayDeduction = roundDiv(salary * counts.half * 100, div100 * 2);
  const net = payableBase - unpaidDeduction - halfDayDeduction + allowances - otherDeductions;
  const missingDays = eligibleDays - counts.recorded;

  // Salary till date: one day's pay for every day already marked as present,
  // weekly off, holiday or paid leave, half a day's pay for a half day.
  // Absent, unpaid leave, leave still awaiting a pay decision and unmarked
  // days add nothing. Allowances / other deductions are left for the final salary.
  // Once every day of the employment period is marked, it equals the month's
  // earned salary (so a full February or 31-day month reaches the full salary).
  const earnedHalfDays = 2 * (counts.present + counts.weeklyOff + counts.holiday + counts.leavePaid) + counts.half;
  const dailyAccrual = roundDiv(salary * earnedHalfDays * 100, div100 * 2);
  const pendingLeaveValue = roundDiv(salary * counts.leavePending * 100, div100);
  const earnedToDate = missingDays === 0
    ? Math.max(0, payableBase - unpaidDeduction - halfDayDeduction - pendingLeaveValue)
    : Math.min(dailyAccrual, payableBase);

  let status = PAYROLL_STATE.READY;
  if (missingDays > 0) status = PAYROLL_STATE.INCOMPLETE;
  else if (counts.leavePending > 0) status = PAYROLL_STATE.LEAVE_PENDING;
  else if (net < 0) status = PAYROLL_STATE.NEGATIVE;

  return {
    eligible: true,
    status,
    base_salary: fromPaise(salary),
    daily_salary: Number((fromPaise(salary) / Number(divisor)).toFixed(6)),
    period_start: periodStart,
    period_end: periodEnd,
    eligible_days: eligibleDays,
    full_month: fullMonth,
    payable_days: fullMonth ? Number(divisor) : payableDays,
    payable_base: fromPaise(payableBase),
    present_days: counts.present,
    absent_days: counts.absent,
    leave_days: counts.leave,
    paid_leave_days: counts.leavePaid,
    unpaid_leave_days: counts.leaveUnpaid,
    pending_leave_days: counts.leavePending,
    half_days: counts.half,
    weekly_offs: counts.weeklyOff,
    holidays: counts.holiday,
    recorded_days: counts.recorded,
    missing_days: missingDays,
    unpaid_deduction: fromPaise(unpaidDeduction),
    half_day_deduction: fromPaise(halfDayDeduction),
    allowances: fromPaise(allowances),
    other_deductions: fromPaise(otherDeductions),
    deductions: fromPaise(unpaidDeduction + halfDayDeduction + otherDeductions),
    net_salary: fromPaise(net),
    earned_days: earnedHalfDays / 2,
    earned_to_date: fromPaise(earnedToDate)
  };
}

/** Attendance % = days present (half day counts 0.5) ÷ days that were expected working days. */
export function attendancePercent({ present = 0, half = 0, absent = 0, leave = 0 }) {
  const working = present + half + absent + leave;
  if (!working) return null;
  return Math.round(((present + half * 0.5) / working) * 1000) / 10;
}
