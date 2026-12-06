import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, CalendarX2, ChevronRight, FileSpreadsheet, Percent, Plane, UserCheck, UserPlus, Users, Wallet } from 'lucide-react';
import { employeeService } from '../services/employeeService.js';
import { loadMonth, buildPayrollLines } from '../services/reportService.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { formatINR, formatINRCompact, formatPercent } from '../utils/format.js';
import { formatDate, monthLabel, todayISO } from '../utils/dateHelpers.js';
import { attendancePercent } from '../utils/salaryCalculator.js';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, LoadingBlock, PageHeader, StatCard } from '../components/common/ui.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { AttendancePill } from '../components/common/StatusPill.jsx';
import { MonthlyAttendanceChart } from '../components/dashboard/MonthlyAttendanceChart.jsx';

/** Good morning / afternoon / evening in India time. */
function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Dashboard() {
  const { profile, user } = useAuth();
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'there';
  // "HR Manager" reads better in full; a personal name is shortened to the first name
  const firstName = /^hr/i.test(displayName) ? displayName : displayName.split(' ')[0];
  const navigate = useNavigate();
  const { settings, divisor } = useSettings();
  const today = todayISO(settings.timezone);
  const [y, m] = today.split('-').map(Number);

  const { data, loading, error, reload } = useAsync(async () => {
    const [all, month] = await Promise.all([employeeService.list(), loadMonth(y, m)]);
    return { all, month };
  }, [y, m]);

  const view = useMemo(() => {
    if (!data) return null;
    const { all, month } = data;
    const active = all.filter((e) => e.is_active);
    const employedToday = month.employees.filter((e) => e.joining_date <= today && (!e.employment_end_date || e.employment_end_date >= today));
    const todayRows = new Map(month.attendance.filter((r) => r.attendance_date === today).map((r) => [r.employee_id, r]));
    const c = { present: 0, absent: 0, leave: 0, half_day: 0, weekly_off: 0, holiday: 0, unmarked: 0 };
    for (const e of employedToday) { const r = todayRows.get(e.id); if (r) c[r.status] += 1; else c.unmarked += 1; }

    const deptMap = new Map();
    for (const e of active) deptMap.set(e.department, (deptMap.get(e.department) || 0) + 1);
    const depts = [...deptMap.entries()].sort((a, b) => b[1] - a[1]);

    const lines = buildPayrollLines(month, divisor);
    const estimate = Math.round(lines.reduce((s, l) => s + l.calc.net_salary, 0) * 100) / 100;
    const earned = Math.round(lines.reduce((s, l) => s + l.calc.earned_to_date, 0) * 100) / 100;
    const missingTotal = lines.reduce((s, l) => s + (l.state === 'finalized' ? 0 : l.calc.missing_days), 0);
    const payStates = { finalized: 0, ready: 0, incomplete: 0, leave_pending: 0, negative: 0 };
    for (const l of lines) if (payStates[l.state] !== undefined) payStates[l.state] += 1;
    // Gross = payable base + allowances; gross − deductions = net (same fields the payroll page shows)
    const round2 = (v) => Math.round(v * 100) / 100;
    const gross = round2(lines.reduce((s, l) => s + l.calc.payable_base + l.calc.allowances, 0));
    const deductions = round2(lines.reduce((s, l) => s + l.calc.deductions, 0));

    return { active, employedToday, todayRows, c, depts, estimate, earned, lines, missingTotal, payStates, gross, deductions,
      pct: attendancePercent({ present: c.present, half: c.half_day, absent: c.absent, leave: c.leave }) };
  }, [data, today, y, m, divisor]);

  if (loading && !data) return <LoadingBlock label="Loading dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  if (!view.active.length && !data.all.length) {
    return (
      <div>
        <PageHeader title={`Welcome to HR Desk`} description={settings.company_name} />
        <Card><EmptyState icon={Users} title="Start by adding your employees" description="Once your team is added you can mark daily attendance, and payroll is calculated automatically every month."
          action={<Button icon={UserPlus} onClick={() => navigate('/employees?new=1')}>Add employee</Button>} /></Card>
      </div>
    );
  }

  const { c } = view;
  const maxDept = view.depts[0]?.[1] || 1;
  const todayList = [...view.employedToday].sort((a, b) => (view.todayRows.has(a.id) ? 1 : 0) - (view.todayRows.has(b.id) ? 1 : 0)).slice(0, 8);

  const { payStates } = view;
  const finalizedPct = view.lines.length ? Math.round((payStates.finalized / view.lines.length) * 100) : 0;

  return (
    <div>
      {/* Greeting */}
      <section className="relative mb-6 flex flex-wrap items-end justify-between gap-4 overflow-hidden border-b border-slate-200 pb-6">
        <div className="pointer-events-none absolute -right-16 -top-36 size-96 bg-forest-glow" aria-hidden />
        <div className="relative min-w-0">
          <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="h-3.5 w-1 rounded-full bg-forest" aria-hidden />{formatDate(today, 'EEEE, d MMMM yyyy')}
          </p>
          <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-tight text-slate-900">{greeting()}, {firstName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Here's what's happening at <span className="font-medium text-slate-700">{settings.company_name}</span> today.
            {c.unmarked > 0 && <> <span className="font-medium text-amber-700">{c.unmarked} of {view.employedToday.length}</span> still need attendance.</>}
          </p>
        </div>
        <div className="relative flex flex-wrap gap-2">
          <Button icon={CalendarCheck2} onClick={() => navigate('/attendance')}>Mark attendance</Button>
          <Button variant="secondary" icon={UserPlus} onClick={() => navigate('/employees?new=1')}>Add employee</Button>
          <Button variant="secondary" icon={Wallet} onClick={() => navigate('/payroll')}>View payroll</Button>
          <Button variant="secondary" icon={FileSpreadsheet} onClick={() => navigate('/reports')}>Reports</Button>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Active employees" value={view.active.length} icon={Users} tone="brand" accent hint={`${view.depts.length} ${view.depts.length === 1 ? 'department' : 'departments'}`} />
        <StatCard label="Present today" value={c.present + c.half_day} icon={UserCheck} tone="green" hint={c.half_day ? `incl. ${c.half_day} half day` : `of ${view.employedToday.length} employed`} />
        <StatCard label="Absent today" value={c.absent} icon={CalendarX2} tone="red" hint={c.unmarked ? `${c.unmarked} not marked yet` : 'All marked'} />
        <StatCard label="On leave today" value={c.leave} icon={Plane} tone="blue" hint={c.weekly_off || c.holiday ? `${c.weekly_off + c.holiday} on weekly off / holiday` : undefined} />
        <StatCard label="Attendance" value={formatPercent(view.pct)} icon={Percent} tone="slate" hint="Present ÷ working today" />
        <StatCard label="Payroll estimate" value={formatINRCompact(view.estimate)} icon={Wallet} highlight
          hint={`${monthLabel(y, m).split(' ')[0]} · ${view.missingTotal ? 'so far' : 'all marked'}`} />
      </div>

      {/* Analytics */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <MonthlyAttendanceChart today={today} onMarkToday={() => navigate('/attendance')} />

        <Card className="flex flex-col">
          <CardHeader title="Department overview" description={`${view.active.length} active employees`} />
          <div className="flex-1 space-y-4 px-5 py-4">
            {view.depts.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No active employees.</p> : view.depts.map(([d, n], i) => (
              <div key={d}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                    <span className={i === 0 ? 'size-2 shrink-0 rounded-full bg-lime-400 ring-2 ring-lime-200' : 'size-2 shrink-0 rounded-full bg-brand-600'} aria-hidden />
                    <span className="truncate">{d}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500"><b className="font-semibold text-slate-900">{n}</b> · {Math.round((n / view.active.length) * 100)}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-forest-bar" style={{ width: `${(n / maxDept) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        {/* Today's attendance */}
        <Card>
          <CardHeader title="Today's attendance" description={c.unmarked ? `${c.unmarked} of ${view.employedToday.length} not marked yet` : `Everyone is marked for ${formatDate(today, 'd MMM')}`}
            actions={<Link to="/attendance"><Button size="sm" variant={c.unmarked ? 'primary' : 'secondary'}>{c.unmarked ? 'Mark attendance' : 'Open attendance'} <ArrowRight className="size-3.5" /></Button></Link>} />
          {todayList.length === 0 ? <EmptyState title="No one is employed today" /> : (
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead><tr className="border-b border-slate-200 text-left">
                  <th className="py-2 pl-5 pr-3">ID</th><th className="py-2 pr-3">Employee</th>
                  <th className="py-2 pr-3">Department</th><th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Remarks</th><th className="py-2 pr-5 text-right"><span className="sr-only">Actions</span></th>
                </tr></thead>
                <tbody>{todayList.map((e) => {
                  const r = view.todayRows.get(e.id);
                  return (
                    <tr key={e.id} className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50">
                      <td className="py-2 pl-5 pr-3 font-mono text-xs text-slate-500">{e.employee_code}</td>
                      <td className="py-2 pr-3 font-medium text-slate-900"><Link className="flex items-center gap-2.5 hover:text-brand-700" to={`/employees/${e.id}`}><Avatar name={e.full_name} className="size-7 text-[11px]" />{e.full_name}</Link></td>
                      <td className="py-2 pr-3 text-slate-600">{e.department}</td>
                      <td className="py-2 pr-3"><AttendancePill status={r?.status} /></td>
                      <td className="max-w-48 truncate py-2 pr-3 text-xs text-slate-500" title={r?.remarks || undefined}>{r?.remarks || '—'}</td>
                      <td className="py-2 pr-5 text-right">
                        <Link to={`/employees/${e.id}`} className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50" aria-label={`View ${e.full_name}`}>View <ChevronRight className="size-3.5" /></Link>
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
              {view.employedToday.length > todayList.length && <p className="border-t border-slate-200 px-5 py-2.5 text-xs text-slate-500">Showing {todayList.length} of {view.employedToday.length}, unmarked first. <Link to="/attendance" className="font-medium text-brand-700 hover:underline">See everyone</Link></p>}
            </div>
          )}
        </Card>

        {/* Monthly payroll summary */}
        <Card className="flex flex-col">
          <CardHeader title={`${monthLabel(y, m)} payroll`} description={view.missingTotal ? 'Estimate from attendance so far' : 'Based on all attendance'}
            actions={<Link to="/payroll" className="text-xs font-medium text-brand-700 hover:underline">Open payroll</Link>} />
          <dl className="divide-y divide-slate-100 px-5 py-1.5 text-[13px]">
            {[['Total employees', view.lines.length], ['Gross salary', formatINR(view.gross)], ['Total deductions', view.deductions ? `− ${formatINR(view.deductions)}` : formatINR(0)]].map(([k, v], i) => (
              <div key={k} className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className={i === 2 && view.deductions ? 'font-medium tabular-nums text-rose-700' : 'font-medium tabular-nums text-slate-900'}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mx-5 mb-4 rounded-xl bg-sage-soft px-4 py-3.5 ring-1 ring-inset ring-brand-100">
            <p className="text-xs font-medium text-brand-700">Net payable</p>
            <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums text-brand-800">{formatINR(view.estimate)}</p>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-600">
              <div className="h-1.5 flex-1 rounded-full bg-white/80"><div className="h-1.5 rounded-full bg-forest-bar" style={{ width: `${finalizedPct}%` }} /></div>
              <span className="shrink-0 tabular-nums">{payStates.finalized} of {view.lines.length} finalized</span>
            </div>
          </div>
          <ul className="space-y-2 px-5 pb-4 text-xs">
            {[['Ready to finalize', payStates.ready, 'bg-brand-600'], ['Attendance incomplete', payStates.incomplete, 'bg-slate-300'],
              ['Leave decision pending', payStates.leave_pending, 'bg-amber-500'], ['Negative net', payStates.negative, 'bg-rose-500']]
              .filter(([, n], i) => i < 2 || n > 0).map(([label, n, dot]) => (
                <li key={label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-600"><span className={`size-1.5 rounded-full ${dot}`} aria-hidden />{label}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{n}</span>
                </li>
              ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
