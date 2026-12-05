import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarX2, CheckCircle2, Lock, RotateCcw, Save, TriangleAlert } from 'lucide-react';
import { attendanceService } from '../../services/attendanceService.js';
import { payrollService } from '../../services/payrollService.js';
import { validateAdjustment } from '../../utils/validation.js';
import { formatINR } from '../../utils/format.js';
import { datesInMonth, formatDate, formatDateTime, minISO } from '../../utils/dateHelpers.js';
import { Alert, Button, cx } from '../common/ui.jsx';
import { Field, Input, Textarea } from '../common/form.jsx';
import { Drawer } from '../common/Modal.jsx';
import { LeavePayPill, PayrollStatePill } from '../common/StatusPill.jsx';

export function PayrollBreakdown({ line, year, month, attendance, today, divisor, onClose, onChanged, onReopen }) {
  const open = Boolean(line);
  const [adj, setAdj] = useState({ allowances: '0', other_deductions: '0', reason: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!line) return;
    setErrors({});
    setAdj({
      allowances: String(Number(line.record?.allowances ?? 0)),
      other_deductions: String(Number(line.record?.other_deductions ?? 0)),
      reason: line.record?.adjustment_reason ?? ''
    });
  }, [line]);

  const rows = useMemo(() => (line ? attendance.filter((r) => r.employee_id === line.employee.id) : []), [line, attendance]);
  if (!open) return null;

  const { employee, calc, state, record } = line;
  const finalized = state === 'finalized';
  const leaveRows = rows.filter((r) => r.status === 'leave' && r.attendance_date >= calc.period_start && r.attendance_date <= calc.period_end);
  const recorded = new Set(rows.map((r) => r.attendance_date));
  const missingDates = datesInMonth(year, month).filter((d) => d >= calc.period_start && d <= minISO(calc.period_end, today) && !recorded.has(d));
  const futureDays = calc.missing_days - missingDates.length;

  const run = async (key, fn, success) => {
    setBusy(key);
    try { await fn(); if (success) toast.success(success); await onChanged(); }
    catch (e) { toast.error(e.message); }
    finally { setBusy(''); }
  };

  const saveAdjustment = () => {
    const { valid, errors: errs, value } = validateAdjustment(adj);
    setErrors(errs);
    if (!valid) return;
    run('adj', () => payrollService.saveAdjustment(employee.id, year, month, value), 'Adjustment saved');
  };
  const setLeave = (ids, status) => run(`leave-${ids.join()}-${status}`, () => attendanceService.setLeavePay(ids, status),
    `${ids.length} leave ${ids.length === 1 ? 'day' : 'days'} marked ${status}`);
  const finalize = () => run('fin', () => payrollService.finalize(year, month, [employee.id]), `Payroll finalized for ${employee.full_name}`);

  const daily = divisor ? calc.base_salary / divisor : 0;
  const unpaidDays = calc.absent_days + calc.unpaid_leave_days;

  return (
    <Drawer open onClose={onClose} title={employee.full_name}
      description={<span className="flex flex-wrap items-center gap-2">{employee.employee_code} · {employee.department} <PayrollStatePill state={state} reopened={line.reopened} /></span>}
      footer={finalized
        ? <Button variant="secondary" icon={RotateCcw} onClick={() => onReopen(line)}>Reopen payroll</Button>
        : <Button variant="success" icon={CheckCircle2} disabled={state !== 'ready'} loading={busy === 'fin'} onClick={finalize}>Finalize salary</Button>}>

      {finalized && (
        <Alert tone="success" icon={Lock} className="mb-4" title="Finalized">
          Saved on {formatDateTime(record.finalized_at)}. This snapshot does not change if attendance is edited later.
        </Alert>
      )}
      {finalized && line.drifted && (
        <Alert tone="warning" className="mb-4" title="Attendance changed after finalization">
          Recalculating today would give {formatINR(line.live.net_salary)}{line.live.status !== 'ready' ? ' (attendance is incomplete or has pending leave)' : ''}. Reopen the payroll if the finalized salary should be corrected.
        </Alert>
      )}
      {line.reopened && !finalized && record?.reopen_reason && (
        <Alert tone="warning" className="mb-4" title="Reopened">“{record.reopen_reason}”</Alert>
      )}

      {/* Calculation */}
      <section className="rounded-xl border border-slate-200">
        <h3 className="border-b border-slate-100 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Salary calculation</h3>
        <dl className="divide-y divide-slate-100 text-sm">
          <Row label="Monthly base salary" value={formatINR(calc.base_salary)} />
          <Row label={`Daily salary (÷ ${divisor})`} value={formatINR(Math.round(daily * 100) / 100)} hint={`${calc.daily_salary.toFixed ? calc.daily_salary.toFixed(6) : calc.daily_salary} exactly`} />
          <Row label="Employed this month" value={`${formatDate(calc.period_start, 'd MMM')} – ${formatDate(calc.period_end, 'd MMM')} (${calc.eligible_days} days)`}
            hint={calc.full_month ? 'Full month: full salary' : `Partial month: paid for ${Math.min(calc.eligible_days, divisor)} of ${divisor} days`} />
          <Row label="Payable base" value={formatINR(calc.payable_base)} strong />
          <Row label={`Unpaid days deduction (${unpaidDays} × daily salary)`} value={`− ${formatINR(calc.unpaid_deduction)}`} tone="neg"
            hint={`${calc.absent_days} absent${calc.unpaid_leave_days ? ` + ${calc.unpaid_leave_days} unpaid leave` : ''}`} />
          <Row label={`Half-day deduction (${calc.half_days} × ½ day)`} value={`− ${formatINR(calc.half_day_deduction)}`} tone="neg" />
          <Row label="Other deductions" value={`− ${formatINR(calc.other_deductions)}`} tone="neg" />
          <Row label="Additional allowances" value={`+ ${formatINR(calc.allowances)}`} tone="pos" />
          <Row label="Net salary" value={formatINR(calc.net_salary)} big />
          <Row label={`Salary till date (${calc.earned_days} paid ${calc.earned_days === 1 ? 'day' : 'days'} marked)`} value={formatINR(calc.earned_to_date)} tone="brand"
            hint={calc.missing_days > 0 ? 'Grows by one day’s pay as each day is marked' : 'Month fully marked: equals the earned salary before adjustments'} />
        </dl>
      </section>

      {/* Attendance counts */}
      <section className="mt-4 grid grid-cols-4 gap-2 text-center">
        {[['Present', calc.present_days], ['Absent', calc.absent_days], ['Leave', calc.leave_days], ['Half days', calc.half_days],
          ['Weekly off', calc.weekly_offs], ['Holidays', calc.holidays], ['Paid leave', calc.paid_leave_days], ['Not marked', calc.missing_days]].map(([k, v]) => (
          <div key={k} className={cx('rounded-lg border px-2 py-2', k === 'Not marked' && v ? 'border-amber-200 bg-amber-50' : 'border-slate-100 bg-slate-50/60')}>
            <p className="text-[11px] text-slate-500">{k}</p><p className="text-base font-semibold tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </section>

      {/* Missing attendance */}
      {!finalized && calc.missing_days > 0 && (
        <section className="mt-4">
          <Alert tone="danger" icon={CalendarX2} title={`${calc.missing_days} ${calc.missing_days === 1 ? 'day has' : 'days have'} no attendance`}>
            {missingDates.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{missingDates.map((d) => (
              <Link key={d} to={`/attendance?date=${d}`} className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">{formatDate(d, 'EEE d MMM')}</Link>
            ))}</div>}
            {futureDays > 0 && <p className="mt-2 text-xs">{futureDays} remaining {futureDays === 1 ? 'day is' : 'days are'} still ahead in this month.</p>}
          </Alert>
        </section>
      )}

      {/* Leave pay decisions */}
      {leaveRows.length > 0 && (
        <section className="mt-4 rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Leave days</h3>
            {!finalized && leaveRows.length > 1 && (
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setLeave(leaveRows.map((r) => r.id), 'paid')}>All paid</Button>
                <Button size="sm" variant="secondary" onClick={() => setLeave(leaveRows.map((r) => r.id), 'unpaid')}>All unpaid</Button>
              </div>
            )}
          </div>
          {calc.pending_leave_days > 0 && !finalized && (
            <p className="flex items-start gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />The leave policy isn't confirmed, so these days are not deducted. Decide paid or unpaid for each day before finalizing.
            </p>
          )}
          <ul className="divide-y divide-slate-100">
            {leaveRows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
                <span className="w-28 text-slate-700">{formatDate(r.attendance_date, 'EEE, d MMM')}</span>
                <LeavePayPill value={r.leave_pay_status} />
                {r.remarks && <span className="truncate text-xs text-slate-500">{r.remarks}</span>}
                {!finalized && (
                  <span className="ml-auto flex gap-1">
                    {['paid', 'unpaid'].map((s) => (
                      <Button key={s} size="sm" variant={r.leave_pay_status === s ? 'primary' : 'ghost'} onClick={() => r.leave_pay_status !== s && setLeave([r.id], s)}
                        loading={busy === `leave-${r.id}-${s}`}>{s === 'paid' ? 'Paid' : 'Unpaid'}</Button>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Adjustments */}
      <section className="mt-4 rounded-xl border border-slate-200 p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Adjustments</h3>
        {finalized ? (
          <p className="text-sm text-slate-600">{Number(calc.allowances) || Number(calc.other_deductions)
            ? <>Allowances {formatINR(calc.allowances)}, other deductions {formatINR(calc.other_deductions)}{record.adjustment_reason ? ` · “${record.adjustment_reason}”` : ''}</>
            : 'No adjustments.'}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Additional allowances (₹)" error={errors.allowances}>
              {({ id, invalid }) => <Input id={id} inputMode="decimal" invalid={invalid} value={adj.allowances} onChange={(e) => setAdj({ ...adj, allowances: e.target.value })} />}
            </Field>
            <Field label="Other deductions (₹)" error={errors.other_deductions}>
              {({ id, invalid }) => <Input id={id} inputMode="decimal" invalid={invalid} value={adj.other_deductions} onChange={(e) => setAdj({ ...adj, other_deductions: e.target.value })} />}
            </Field>
            <Field label="Reason" error={errors.reason} className="sm:col-span-2" hint="Required when any amount is entered. Stored with the payroll and in the audit log.">
              {({ id, invalid }) => <Textarea id={id} rows={2} invalid={invalid} maxLength={500} value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} placeholder="e.g. Diwali bonus, salary advance recovery" />}
            </Field>
            <div className="sm:col-span-2"><Button variant="secondary" icon={Save} loading={busy === 'adj'} onClick={saveAdjustment}>Save adjustment</Button></div>
          </div>
        )}
      </section>

      {!finalized && state !== 'ready' && (
        <p className="mt-4 text-xs text-slate-500">
          {state === 'incomplete' && 'Mark the missing attendance days to finalize this salary.'}
          {state === 'leave_pending' && 'Decide whether each leave day is paid or unpaid to finalize this salary.'}
          {state === 'negative' && 'Deductions are larger than the salary. Reduce the other deductions to finalize.'}
        </p>
      )}
    </Drawer>
  );
}

function Row({ label, value, hint, tone, strong, big }) {
  return (
    <div className={cx('flex items-start justify-between gap-4 px-4 py-2.5', big && 'bg-slate-50')}>
      <dt className="min-w-0 text-slate-600">{label}{hint && <span className="block text-xs text-slate-400">{hint}</span>}</dt>
      <dd className={cx('shrink-0 text-right tabular-nums', tone === 'neg' && 'text-rose-600', tone === 'pos' && 'text-emerald-700', tone === 'brand' && 'font-semibold text-brand-700',
        strong && 'font-semibold text-slate-900', big && 'text-lg font-semibold text-slate-900')}>{value}</dd>
    </div>
  );
}
