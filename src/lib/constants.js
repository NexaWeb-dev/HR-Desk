/** Attendance statuses: labels, keyboard shortcuts and colours used everywhere. */
// pill: badge · active: selected button (soft tint, strong text) · cell: calendar/grid square · chart: hex for charts
export const ATTENDANCE_STATUSES = [
  { value: 'present', label: 'Present', short: 'P', key: 'p', dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-500/25', active: 'bg-emerald-100 text-emerald-800 ring-emerald-500 ring-[1.5px]', cell: 'bg-emerald-100 text-emerald-800', chart: '#16A36A' },
  { value: 'absent', label: 'Absent', short: 'A', key: 'a', dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 ring-rose-500/25', active: 'bg-rose-100 text-rose-800 ring-rose-500 ring-[1.5px]', cell: 'bg-rose-100 text-rose-800', chart: '#DC4B4B' },
  { value: 'leave', label: 'Leave', short: 'L', key: 'l', dot: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700 ring-blue-500/25', active: 'bg-blue-100 text-blue-800 ring-blue-500 ring-[1.5px]', cell: 'bg-blue-100 text-blue-800', chart: '#3B82F6' },
  { value: 'half_day', label: 'Half Day', short: 'H', key: 'h', dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-700 ring-amber-500/30', active: 'bg-amber-100 text-amber-800 ring-amber-500 ring-[1.5px]', cell: 'bg-amber-100 text-amber-800', chart: '#E99A32' },
  { value: 'weekly_off', label: 'Weekly Off', short: 'W', key: 'w', dot: 'bg-gray-400', pill: 'bg-gray-50 text-gray-600 ring-gray-400/35', active: 'bg-gray-100 text-gray-700 ring-gray-400 ring-[1.5px]', cell: 'bg-gray-100 text-gray-700', chart: '#94A3B8' },
  { value: 'holiday', label: 'Holiday', short: 'O', key: 'o', dot: 'bg-violet-500', pill: 'bg-violet-50 text-violet-700 ring-violet-500/25', active: 'bg-violet-100 text-violet-800 ring-violet-500 ring-[1.5px]', cell: 'bg-violet-100 text-violet-800', chart: '#8B70C8' }
];

export const STATUS_BY_VALUE = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s.value, s]));

export const LEAVE_PAY = {
  pending: { label: 'Pay pending', className: 'bg-amber-50 text-amber-700 ring-amber-500/30' },
  paid: { label: 'Paid leave', className: 'bg-emerald-50 text-emerald-700 ring-emerald-500/25' },
  unpaid: { label: 'Unpaid leave', className: 'bg-rose-50 text-rose-700 ring-rose-500/25' }
};

export const PAYROLL_STATE_META = {
  finalized: { label: 'Finalized', className: 'bg-emerald-50 text-emerald-700 ring-emerald-500/25' },
  reopened: { label: 'Reopened', className: 'bg-amber-50 text-amber-700 ring-amber-500/30' },
  ready: { label: 'Ready', className: 'bg-brand-50 text-brand-700 ring-brand-600/20' },
  leave_pending: { label: 'Leave policy pending', className: 'bg-amber-50 text-amber-700 ring-amber-500/30' },
  incomplete: { label: 'Incomplete attendance', className: 'bg-rose-50 text-rose-700 ring-rose-500/25' },
  negative: { label: 'Negative net', className: 'bg-rose-50 text-rose-700 ring-rose-500/25' }
};

/** Remark the database puts on weekly offs it marks automatically (see apply_weekly_offs). */
export const AUTO_WEEKLY_OFF_REMARK = 'Auto: weekly off';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
