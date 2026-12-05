import { employeeService } from './employeeService.js';
import { attendanceService } from './attendanceService.js';
import { payrollService } from './payrollService.js';
import { holidayService } from './settingsService.js';
import { monthBounds } from '../utils/dateHelpers.js';
import { calculatePayroll } from '../utils/salaryCalculator.js';

/**
 * Everything needed to show or export one month: the employees who were
 * employed during it, their attendance, stored payroll rows and holidays.
 */
export async function loadMonth(year, month) {
  const { start, end } = monthBounds(year, month);
  const [employees, attendance, payrollRows, holidays] = await Promise.all([
    employeeService.employedBetween(start, end),
    attendanceService.forRange(start, end),
    payrollService.forMonth(year, month),
    holidayService.between(start, end)
  ]);
  return { year, month, start, end, employees, attendance, payrollRows, holidays };
}

/** Group attendance rows by employee id. */
export function byEmployee(attendance) {
  const map = new Map();
  for (const r of attendance) {
    if (!map.has(r.employee_id)) map.set(r.employee_id, []);
    map.get(r.employee_id).push(r);
  }
  return map;
}

/**
 * One payroll line per employee: the stored snapshot when finalised,
 * otherwise a live preview calculated from attendance and adjustments.
 */
export function buildPayrollLines({ year, month, employees, attendance, payrollRows }, divisor = 30) {
  const att = byEmployee(attendance);
  const stored = new Map(payrollRows.map((p) => [p.employee_id, p]));
  const lines = [];
  for (const emp of employees) {
    const row = stored.get(emp.id) || null;
    const live = calculatePayroll({ employee: emp, year, month, attendance: att.get(emp.id) || [], adjustment: row, divisor });
    if (!live.eligible) continue;
    if (row && row.status === 'finalized') {
      const snapshot = {
        ...live,
        base_salary: Number(row.base_salary), daily_salary: Number(row.daily_salary),
        period_start: row.period_start, period_end: row.period_end, eligible_days: row.eligible_days,
        payable_base: Number(row.payable_base), present_days: Number(row.present_days), absent_days: Number(row.absent_days),
        leave_days: Number(row.leave_days), paid_leave_days: Number(row.paid_leave_days), unpaid_leave_days: Number(row.unpaid_leave_days),
        pending_leave_days: 0, half_days: Number(row.half_days), weekly_offs: Number(row.weekly_offs), holidays: Number(row.holidays),
        missing_days: 0, unpaid_deduction: Number(row.unpaid_deduction), half_day_deduction: Number(row.half_day_deduction),
        allowances: Number(row.allowances), other_deductions: Number(row.other_deductions), deductions: Number(row.deductions),
        net_salary: Number(row.net_salary)
      };
      // A finalized month is complete: salary till date = earned salary before adjustments
      snapshot.earned_to_date = Math.round((snapshot.payable_base - snapshot.unpaid_deduction - snapshot.half_day_deduction) * 100) / 100;
      snapshot.earned_days = snapshot.present_days + snapshot.weekly_offs + snapshot.holidays + snapshot.paid_leave_days + snapshot.half_days / 2;
      const drifted = live.status !== 'ready' || live.net_salary !== snapshot.net_salary
        || JSON.stringify(normalizeSnap(row.attendance_snapshot)) !== JSON.stringify(normalizeSnap(att.get(emp.id) || [], live));
      lines.push({ employee: emp, record: row, calc: snapshot, state: 'finalized', live, drifted });
    } else {
      lines.push({ employee: emp, record: row, calc: live, state: live.status, live, drifted: false, reopened: row?.status === 'reopened' });
    }
  }
  return lines;
}

function normalizeSnap(rows, live = null) {
  return (rows || [])
    .filter((r) => !live || ((r.attendance_date || r.date) >= live.period_start && (r.attendance_date || r.date) <= live.period_end))
    .map((r) => `${r.attendance_date || r.date}:${r.status}:${r.leave_pay_status || ''}`)
    .sort();
}
