import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, CalendarX2, FileSpreadsheet, Percent, Plane, UserCheck, UserPlus, Users, Wallet } from 'lucide-react';
import { employeeService } from '../services/employeeService.js';
import { loadMonth, buildPayrollLines } from '../services/reportService.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { formatINRCompact, formatPercent } from '../utils/format.js';
import { formatDate, monthLabel, todayISO } from '../utils/dateHelpers.js';
import { attendancePercent } from '../utils/salaryCalculator.js';
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, LoadingBlock, PageHeader, StatCard } from '../components/common/ui.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { AttendancePill } from '../components/common/StatusPill.jsx';
import { MonthlyAttendanceChart } from '../components/dashboard/MonthlyAttendanceChart.jsx';

const DEPT_COLORS = ['from-indigo-500 to-violet-500', 'from-emerald-500 to-teal-500', 'from-amber-400 to-orange-500', 'from-rose-500 to-pink-500',
  'from-sky-500 to-cyan-500', 'from-fuchsia-500 to-purple-500', 'from-lime-500 to-green-600', 'from-blue-500 to-indigo-600'];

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

    return { active, employedToday, todayRows, c, depts, estimate, earned, lines, missingTotal,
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

  return (
    <div>
      <section className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-6 text-white shadow-lg shadow-indigo-600/20 sm:px-8">
        <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-28 right-40 size-64 rounded-full bg-cyan-300/20 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-sm text-indigo-100">{settings.company_name} · {formatDate(today, 'EEEE, d MMMM yyyy')}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{greeting()}, {firstName}</h1>
            <p className="mt-1.5 text-sm text-indigo-100">
              {c.unmarked
                ? <>{c.unmarked} of {view.employedToday.length} employees still need today's attendance.</>
                : <>Everyone is marked for today. Nice work!</>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => navigate('/attendance')} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-indigo-700 shadow-md transition hover:bg-indigo-50">
              <CalendarCheck2 className="size-4" /> Mark attendance
            </button>
            {[['/employees?new=1', 'Add employee', UserPlus], ['/payroll', 'View payroll', Wallet], ['/reports', 'Reports', FileSpreadsheet]].map(([to, label, Icon]) => (
              <button key={to} type="button" onClick={() => navigate(to)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/10 px-3.5 text-sm font-medium text-white ring-1 ring-inset ring-white/25 backdrop-blur transition hover:bg-white/20">
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Active employees" value={view.active.length} icon={Users} tone="blue" hint={`${view.depts.length} departments`} />
        <StatCard label="Present today" value={c.present + c.half_day} icon={UserCheck} tone="green" hint={c.half_day ? `incl. ${c.half_day} half day` : `of ${view.employedToday.length}`} />
        <StatCard label="Absent today" value={c.absent} icon={CalendarX2} tone="red" />
        <StatCard label="On leave today" value={c.leave} icon={Plane} tone="violet" />
        <StatCard label="Attendance today" value={formatPercent(view.pct)} icon={Percent} tone="cyan" hint={c.unmarked ? `${c.unmarked} not marked yet` : 'All marked'} />
        <StatCard label={`${monthLabel(y, m).split(' ')[0]} payroll (est.)`} value={formatINRCompact(view.estimate)} icon={Wallet} tone="amber"
          hint={view.missingTotal ? 'Based on attendance so far' : 'Based on all attendance'} />
        <StatCard label="Salary till date" value={formatINRCompact(view.earned)} icon={Wallet} tone="indigo"
          hint={`Earned 1–${Number(today.slice(8))} ${monthLabel(y, m).split(' ')[0].slice(0, 3)}`} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <MonthlyAttendanceChart today={today} onMarkToday={() => navigate('/attendance')} />

        <Card>
          <CardHeader title="Departments" description="Active employees by department" />
          <div className="space-y-3 px-5 py-4">
            {view.depts.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No active employees.</p> : view.depts.map(([d, n], i) => {
              const col = DEPT_COLORS[i % DEPT_COLORS.length];
              return (
                <div key={d}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium text-slate-700"><span className={`size-2.5 rounded-full bg-gradient-to-br ${col}`} />{d}</span>
                    <span className="tabular-nums text-slate-500">{n} {n === 1 ? 'person' : 'people'} · {Math.round((n / view.active.length) * 100)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100"><div className={`h-2.5 rounded-full bg-gradient-to-r ${col}`} style={{ width: `${(n / maxDept) * 100}%` }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Today's attendance" description={c.unmarked ? `${c.unmarked} of ${view.employedToday.length} employees not marked yet` : `Everyone is marked for ${formatDate(today, 'd MMM')}`}
          actions={<Link to="/attendance"><Button size="sm" variant={c.unmarked ? 'primary' : 'secondary'}>{c.unmarked ? 'Mark attendance' : 'Open attendance'} <ArrowRight className="size-3.5" /></Button></Link>} />
        {todayList.length === 0 ? <EmptyState title="No one is employed today" /> : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="py-2.5 pl-5 pr-3 font-medium">Employee</th><th className="py-2.5 pr-3 font-medium">ID</th>
                <th className="py-2.5 pr-3 font-medium">Department</th><th className="py-2.5 pr-5 font-medium">Status</th>
              </tr></thead>
              <tbody>{todayList.map((e) => (
                <tr key={e.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 pl-5 pr-3 font-medium text-slate-900"><Link className="flex items-center gap-2.5 hover:text-brand-700" to={`/employees/${e.id}`}><Avatar name={e.full_name} className="size-7 text-[11px]" />{e.full_name}</Link></td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{e.employee_code}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{e.department}</td>
                  <td className="py-2.5 pr-5"><AttendancePill status={view.todayRows.get(e.id)?.status} /></td>
                </tr>
              ))}</tbody>
            </table>
            {view.employedToday.length > todayList.length && <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">Showing {todayList.length} of {view.employedToday.length}, unmarked first. <Link to="/attendance" className="font-medium text-brand-700 hover:underline">See everyone</Link></p>}
          </div>
        )}
      </Card>
    </div>
  );
}
