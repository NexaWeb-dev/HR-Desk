import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Briefcase, CalendarDays, Mail, Pencil, Phone, UserCheck, UserMinus, Wallet } from 'lucide-react';
import { employeeService } from '../services/employeeService.js';
import { attendanceService } from '../services/attendanceService.js';
import { payrollService } from '../services/payrollService.js';
import { useAsync } from '../hooks/useAsync.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { formatINR } from '../utils/format.js';
import { daysBetween, formatDate, formatDateTime, maxISO, minISO, monthBounds, monthLabel, todayISO } from '../utils/dateHelpers.js';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, LoadingBlock, cx } from '../components/common/ui.jsx';
import { MonthPicker } from '../components/common/MonthPicker.jsx';
import { MonthCalendar, SummaryStrip } from '../components/attendance/MonthCalendar.jsx';
import { EmployeeForm } from '../components/employees/EmployeeForm.jsx';
import { DeactivateDialog } from '../components/employees/DeactivateDialog.jsx';
import { PeriodSalary } from '../components/employees/PeriodSalary.jsx';
import { AttendancePill as StatusLabel, LeavePayPill as LeaveTag, PayrollStatePill } from '../components/common/StatusPill.jsx';

export default function EmployeeProfile() {
  const { id } = useParams();
  const { settings } = useSettings();
  const today = todayISO(settings.timezone);
  const [ty, tm] = today.split('-').map(Number);
  const [period, setPeriod] = useState({ year: ty, month: tm });
  const [params, setParams] = useSearchParams();
  const tab = ['attendance', 'payroll', 'period'].includes(params.get('tab')) ? params.get('tab') : 'attendance';
  const setTab = (t) => setParams((p) => { const n = new URLSearchParams(p); if (t === 'attendance') n.delete('tab'); else n.set('tab', t); return n; }, { replace: true });
  const setRange = (from, to) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', 'period'); n.set('from', from); n.set('to', to); return n; }, { replace: true });
  const [editing, setEditing] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const emp = useAsync(() => employeeService.get(id), [id]);
  const { start, end } = monthBounds(period.year, period.month);
  const att = useAsync(() => attendanceService.forRange(start, end, id), [id, start, end]);
  const pay = useAsync(() => payrollService.forEmployee(id), [id]);

  const e = emp.data;
  const missing = useMemo(() => {
    if (!e || !att.data) return 0;
    const ps = maxISO(start, e.joining_date);
    const pe = minISO(minISO(end, e.employment_end_date || end), today);
    if (ps > pe) return 0;
    return daysBetween(ps, pe) - att.data.filter((r) => r.attendance_date >= ps && r.attendance_date <= pe).length;
  }, [e, att.data, start, end, today]);

  if (emp.loading && !e) return <LoadingBlock />;
  if (emp.error) return <ErrorState message={emp.error} onRetry={emp.reload} />;

  const reactivate = async () => {
    try { await employeeService.reactivate(e.id); toast.success(`${e.full_name} is active again`); emp.reload(); }
    catch (err) { toast.error('Could not reactivate', { description: err.message }); }
  };

  return (
    <div>
      <Link to="/employees" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="size-4" /> Employees</Link>

      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={e.full_name} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">{e.full_name}</h1>
              <span className="font-mono text-xs text-slate-500">{e.employee_code}</span>
              {e.is_active ? <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-600/20" dot="bg-emerald-500">Active</Badge>
                : <Badge className="bg-slate-100 text-slate-600 ring-slate-500/20">Inactive</Badge>}
            </div>
            <p className="mt-0.5 text-sm text-slate-500">{e.designation} · {e.department}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5"><Wallet className="size-4 text-slate-400" />{formatINR(e.monthly_salary)} / month</span>
              <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4 text-slate-400" />Joined {formatDate(e.joining_date)}{e.employment_end_date && ` · Last day ${formatDate(e.employment_end_date)}`}</span>
              {e.email && <a href={`mailto:${e.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700"><Mail className="size-4 text-slate-400" />{e.email}</a>}
              {e.phone && <a href={`tel:${e.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700"><Phone className="size-4 text-slate-400" />{e.phone}</a>}
            </div>
            {e.notes && <p className="mt-3 max-w-2xl whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{e.notes}</p>}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
            {e.is_active ? <Button variant="secondary" icon={UserMinus} onClick={() => setDeactivating(true)}>Deactivate</Button>
              : <Button variant="secondary" icon={UserCheck} onClick={reactivate}>Reactivate</Button>}
          </div>
        </div>
      </Card>

      <div className="mb-4 flex gap-1 border-b border-slate-200" role="tablist">
        {[['attendance', 'Attendance history'], ['payroll', 'Payroll history'], ['period', 'Salary for a period']].map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={cx('-mb-px border-b-2 px-3 py-2 text-sm font-medium', tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
        ))}
      </div>

      {tab === 'period' ? (
        <PeriodSalary employee={e} today={today}
          from={params.get('from') || maxISO(monthBounds(ty, tm).start, e.joining_date)}
          to={params.get('to') || today}
          onChange={setRange} />
      ) : tab === 'attendance' ? (
        <Card>
          <CardHeader title={monthLabel(period.year, period.month)} description="Each day's status. Days before joining or after leaving are greyed out."
            actions={<MonthPicker year={period.year} month={period.month} maxYear={ty} maxMonth={tm} minYear={Number(e.joining_date.slice(0, 4))} onChange={(year, month) => setPeriod({ year, month })} />} />
          <div className="space-y-5 p-5">
            {att.loading && !att.data ? <LoadingBlock /> : att.error ? <ErrorState message={att.error} onRetry={att.reload} /> : (
              <>
                <SummaryStrip rows={att.data} missing={missing} />
                <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
                  <MonthCalendar year={period.year} month={period.month} rows={att.data} employee={e} today={today} />
                  <div className="scroll-thin max-h-[420px] overflow-y-auto rounded-lg border border-slate-100">
                    {att.data.length === 0 ? <EmptyState title="No attendance recorded this month" /> : (
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 bg-white"><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Remarks</th></tr></thead>
                        <tbody>{att.data.map((r) => (
                          <tr key={r.id} className="border-b border-slate-50 last:border-0">
                            <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{formatDate(r.attendance_date, 'EEE, d MMM')}</td>
                            <td className="px-3 py-1.5"><AttendanceStatus row={r} /></td>
                            <td className="px-3 py-1.5 text-xs text-slate-500">{r.remarks || ''}</td>
                          </tr>))}</tbody>
                      </table>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Payroll history" description="Finalized salaries are stored as monthly snapshots." />
          {pay.loading && !pay.data ? <LoadingBlock /> : pay.error ? <ErrorState message={pay.error} onRetry={pay.reload} />
            : !pay.data?.some((p) => p.status !== 'draft') ? <EmptyState icon={Briefcase} title="No finalized payroll yet" description="Finalize a month on the Payroll page and it will appear here." />
            : (
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Month</th><th className="px-3 py-2.5 text-right font-medium">Base</th>
                    <th className="px-3 py-2.5 text-right font-medium">Deductions</th><th className="px-3 py-2.5 text-right font-medium">Allowances</th>
                    <th className="px-3 py-2.5 text-right font-medium">Net salary</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-4 py-2.5 font-medium">Finalized</th>
                  </tr></thead>
                  <tbody>
                    {pay.data.filter((p) => p.status !== 'draft').map((p) => (
                      <tr key={p.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-2.5 font-medium text-slate-800"><Link className="hover:text-brand-700" to={`/payroll?year=${p.year}&month=${p.month}`}>{monthLabel(p.year, p.month)}</Link></td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatINR(p.payable_base)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-rose-600">{formatINR(p.deductions)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{formatINR(p.allowances)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatINR(p.net_salary)}</td>
                        <td className="px-3 py-2.5"><PayrollStatePill state={p.status} /></td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{formatDateTime(p.finalized_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </Card>
      )}

      <EmployeeForm open={editing} employee={e} onClose={() => setEditing(false)} onSaved={() => emp.reload()} />
      {deactivating && <DeactivateDialog employee={e} onClose={() => setDeactivating(false)} onDone={() => emp.reload()} />}
    </div>
  );
}

function AttendanceStatus({ row }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusLabel status={row.status} />
      {row.status === 'leave' && <LeaveTag value={row.leave_pay_status} />}
    </span>
  );
}
