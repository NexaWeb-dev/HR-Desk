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
import { Button, Card, CardHeader, EmptyState, ErrorState, LoadingBlock, PageHeader, StatCard } from '../components/common/ui.jsx';
import { AttendancePill } from '../components/common/StatusPill.jsx';
import { MonthlyAttendanceChart } from '../components/dashboard/MonthlyAttendanceChart.jsx';

export default function Dashboard() {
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
      <PageHeader title="Dashboard" description={`${settings.company_name} · ${formatDate(today, 'EEEE, d MMMM yyyy')}`}
        actions={<>
          <Button variant="secondary" icon={UserPlus} onClick={() => navigate('/employees?new=1')}>Add employee</Button>
          <Button variant="secondary" icon={Wallet} onClick={() => navigate('/payroll')}>View payroll</Button>
          <Button variant="secondary" icon={FileSpreadsheet} onClick={() => navigate('/reports')}>Download report</Button>
          <Button icon={CalendarCheck2} onClick={() => navigate('/attendance')}>Mark attendance</Button>
        </>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Active employees" value={view.active.length} icon={Users} tone="blue" hint={`${view.depts.length} departments`} />
        <StatCard label="Present today" value={c.present + c.half_day} icon={UserCheck} tone="green" hint={c.half_day ? `incl. ${c.half_day} half day` : `of ${view.employedToday.length}`} />
        <StatCard label="Absent today" value={c.absent} icon={CalendarX2} tone="red" />
        <StatCard label="On leave today" value={c.leave} icon={Plane} tone="violet" />
        <StatCard label="Attendance today" value={formatPercent(view.pct)} icon={Percent} tone="slate" hint={c.unmarked ? `${c.unmarked} not marked yet` : 'All marked'} />
        <StatCard label={`${monthLabel(y, m).split(' ')[0]} payroll (est.)`} value={formatINRCompact(view.estimate)} icon={Wallet} tone="amber"
          hint={view.missingTotal ? 'Based on attendance so far' : 'Based on all attendance'} />
        <StatCard label="Salary till date" value={formatINRCompact(view.earned)} icon={Wallet} tone="blue"
          hint={`Earned 1–${Number(today.slice(8))} ${monthLabel(y, m).split(' ')[0].slice(0, 3)}`} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <MonthlyAttendanceChart today={today} onMarkToday={() => navigate('/attendance')} />

        <Card>
          <CardHeader title="Departments" description="Active employees by department" />
          <div className="space-y-3 px-5 py-4">
            {view.depts.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No active employees.</p> : view.depts.map(([d, n]) => (
              <div key={d}>
                <div className="mb-1 flex justify-between text-sm"><span className="text-slate-700">{d}</span><span className="tabular-nums text-slate-500">{n}</span></div>
                <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${(n / maxDept) * 100}%` }} /></div>
              </div>
            ))}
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
                  <td className="py-2.5 pl-5 pr-3 font-medium text-slate-900"><Link className="hover:text-brand-700" to={`/employees/${e.id}`}>{e.full_name}</Link></td>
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
