/**
 * Salary and attendance for any date range (e.g. 13 June – 23 August).
 *
 * The range is split into calendar months and each piece is valued with the
 * same calculatePayroll() the Payroll page uses, so nothing here is a new
 * pay rule:
 *   - a whole employed month that is fully marked pays like monthly payroll
 *     (full salary minus absences, unpaid leave and half days);
 *   - a partial month pays one day's salary (monthly ÷ 30) for every day
 *     marked present, weekly off, holiday or paid leave, half for a half day.
 * Absent, unpaid leave, leave still awaiting a decision and unmarked days pay
 * nothing. Allowances / other deductions are monthly and are not included.
 * Days after `today`, before joining or after the last working day are not counted.
 */
import { calculatePayroll, fromPaise, toPaise } from './salaryCalculator.js';
import { daysBetween, maxISO, minISO, monthBounds, shiftDate } from './dateHelpers.js';

const STATUSES = ['present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday'];
const emptyCounts = () => ({ present: 0, absent: 0, leave: 0, paid_leave: 0, unpaid_leave: 0, pending_leave: 0, half_day: 0, weekly_off: 0, holiday: 0, unmarked: 0 });

function addCounts(into, c) {
  for (const k of Object.keys(into)) into[k] += c[k];
}

/** Each calendar month touched by [from, to] as { year, month, from, to }. */
export function splitByMonth(from, to) {
  const parts = [];
  let cursor = from;
  while (cursor <= to) {
    const [y, m] = cursor.split('-').map(Number);
    const { end } = monthBounds(y, m);
    parts.push({ year: y, month: m, from: cursor, to: minISO(end, to) });
    cursor = shiftDate(end, 1);
  }
  return parts;
}

/**
 * @param {object}   p
 * @param {object}   p.employee    { monthly_salary, joining_date, employment_end_date }
 * @param {string}   p.from        'YYYY-MM-DD'
 * @param {string}   p.to          'YYYY-MM-DD' (inclusive)
 * @param {object[]} p.attendance  rows { attendance_date, status, leave_pay_status } covering the range
 * @param {string}   p.today       company today; later days are not counted
 * @param {number}   [p.divisor=30]
 */
export function calculatePeriodSalary({ employee, from, to, attendance = [], today, divisor = 30 }) {
  if (from > to) throw new Error('The start date must be on or before the end date');

  // The part of the range that can actually be counted
  const countFrom = maxISO(from, employee.joining_date);
  const countTo = minISO(minISO(to, employee.employment_end_date || to), today);

  const totals = emptyCounts();
  const months = [];
  let earned = 0;
  let fullPay = 0;
  let paidDays = 0;

  if (countFrom <= countTo) {
    const byDate = new Map(attendance.map((r) => [r.attendance_date, r]));
    for (const seg of splitByMonth(countFrom, countTo)) {
      const rows = [];
      const counts = emptyCounts();
      const allPresent = [];
      for (let d = seg.from; d <= seg.to; d = shiftDate(d, 1)) {
        allPresent.push({ attendance_date: d, status: 'present', leave_pay_status: null });
        const r = byDate.get(d);
        if (!r || !STATUSES.includes(r.status)) { counts.unmarked += 1; continue; }
        rows.push(r);
        counts[r.status] += 1;
        if (r.status === 'leave') {
          if (r.leave_pay_status === 'paid') counts.paid_leave += 1;
          else if (r.leave_pay_status === 'unpaid') counts.unpaid_leave += 1;
          else counts.pending_leave += 1;
        }
      }
      const actual = calculatePayroll({ employee, year: seg.year, month: seg.month, attendance: rows, divisor });
      const ideal = calculatePayroll({ employee, year: seg.year, month: seg.month, attendance: allPresent, divisor });
      const segEarned = actual.eligible ? actual.earned_to_date : 0;
      const segFull = ideal.eligible ? ideal.earned_to_date : 0;
      earned += toPaise(segEarned);
      fullPay += toPaise(segFull);
      paidDays += actual.eligible ? actual.earned_days : 0;
      addCounts(totals, counts);
      months.push({
        ...seg,
        days: daysBetween(seg.from, seg.to),
        whole_month: seg.from === monthBounds(seg.year, seg.month).start && seg.to === monthBounds(seg.year, seg.month).end,
        counts,
        daily_salary: actual.daily_salary,
        paid_days: actual.earned_days,
        earned: segEarned,
        full_pay: segFull
      });
    }
  }

  // Every date of the range, for the day-by-day view
  const byDay = new Map(attendance.map((r) => [r.attendance_date, r]));
  const days = [];
  for (let d = from; d <= to; d = shiftDate(d, 1)) {
    const r = byDay.get(d);
    const reason = d < employee.joining_date ? 'before_joining'
      : employee.employment_end_date && d > employee.employment_end_date ? 'after_leaving'
      : d > today ? 'future' : null;
    const status = !reason && r && STATUSES.includes(r.status) ? r.status : null;
    const pay = reason || !status ? 'none'
      : status === 'half_day' ? 'half'
      : status === 'absent' || (status === 'leave' && r.leave_pay_status !== 'paid') ? 'none'
      : 'full';
    days.push({ date: d, counted: !reason, reason, status, leave_pay_status: status === 'leave' ? r.leave_pay_status : null, remarks: status ? r.remarks || null : null, pay });
  }

  const rangeDays = daysBetween(from, to);
  const countedDays = countFrom <= countTo ? daysBetween(countFrom, countTo) : 0;
  return {
    from,
    to,
    count_from: countFrom <= countTo ? countFrom : null,
    count_to: countFrom <= countTo ? countTo : null,
    range_days: rangeDays,
    counted_days: countedDays,
    not_counted_days: rangeDays - countedDays,
    counts: totals,
    paid_days: paidDays,
    earned: fromPaise(earned),
    full_pay: fromPaise(fullPay),
    not_paid: fromPaise(fullPay - earned),
    days,
    months
  };
}
