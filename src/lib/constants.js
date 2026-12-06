/** Attendance statuses: labels, keyboard shortcuts and colours used everywhere. */
export const ATTENDANCE_STATUSES = [
  { value: 'present', label: 'Present', short: 'P', key: 'p', dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', active: 'bg-emerald-600 text-white ring-emerald-600', cell: 'bg-emerald-100 text-emerald-800', chart: '#10b981' },
  { value: 'absent', label: 'Absent', short: 'A', key: 'a', dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 ring-rose-600/20', active: 'bg-rose-600 text-white ring-rose-600', cell: 'bg-rose-100 text-rose-800', chart: '#f43f5e' },
  { value: 'leave', label: 'Leave', short: 'L', key: 'l', dot: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700 ring-blue-600/20', active: 'bg-blue-600 text-white ring-blue-600', cell: 'bg-blue-100 text-blue-800', chart: '#3b82f6' },
  { value: 'half_day', label: 'Half Day', short: 'H', key: 'h', dot: 'bg-orange-500', pill: 'bg-orange-50 text-orange-700 ring-orange-600/20', active: 'bg-orange-500 text-white ring-orange-500', cell: 'bg-orange-100 text-orange-800', chart: '#f97316' },
  { value: 'weekly_off', label: 'Weekly Off', short: 'W', key: 'w', dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-600 ring-slate-500/20', active: 'bg-slate-600 text-white ring-slate-600', cell: 'bg-slate-200 text-slate-700', chart: '#94a3b8' },
  { value: 'holiday', label: 'Holiday', short: 'O', key: 'o', dot: 'bg-violet-500', pill: 'bg-violet-50 text-violet-700 ring-violet-600/20', active: 'bg-violet-600 text-white ring-violet-600', cell: 'bg-violet-100 text-violet-800', chart: '#8b5cf6' }
];

export const STATUS_BY_VALUE = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s.value, s]));

export const LEAVE_PAY = {
  pending: { label: 'Pay pending', className: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  paid: { label: 'Paid leave', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  unpaid: { label: 'Unpaid leave', className: 'bg-rose-50 text-rose-700 ring-rose-600/20' }
};

export const PAYROLL_STATE_META = {
  finalized: { label: 'Finalized', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  reopened: { label: 'Reopened', className: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  ready: { label: 'Ready', className: 'bg-blue-50 text-blue-700 ring-blue-600/20' },
  leave_pending: { label: 'Leave policy pending', className: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  incomplete: { label: 'Incomplete attendance', className: 'bg-rose-50 text-rose-700 ring-rose-600/20' },
  negative: { label: 'Negative net', className: 'bg-rose-50 text-rose-700 ring-rose-600/20' }
};

/** Remark the database puts on weekly offs it marks automatically (see apply_weekly_offs). */
export const AUTO_WEEKLY_OFF_REMARK = 'Auto: weekly off';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
