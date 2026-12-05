import { LEAVE_PAY, PAYROLL_STATE_META, STATUS_BY_VALUE } from '../../lib/constants.js';
import { Badge } from './ui.jsx';

export function AttendancePill({ status }) {
  if (!status) return <Badge className="bg-white text-slate-500 ring-slate-300 ring-dashed">Not marked</Badge>;
  const s = STATUS_BY_VALUE[status];
  return <Badge className={s.pill} dot={s.dot}>{s.label}</Badge>;
}

export function LeavePayPill({ value }) {
  const m = LEAVE_PAY[value];
  return m ? <Badge className={m.className}>{m.label}</Badge> : null;
}

export function PayrollStatePill({ state, reopened }) {
  const m = PAYROLL_STATE_META[state] || PAYROLL_STATE_META.ready;
  return (
    <span className="inline-flex items-center gap-1">
      <Badge className={m.className}>{m.label}</Badge>
      {reopened && state !== 'finalized' && <Badge className={PAYROLL_STATE_META.reopened.className}>Reopened</Badge>}
    </span>
  );
}
