import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarRange, Eye } from 'lucide-react';
import { loadMonth } from '../services/reportService.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useExcelPreview } from '../hooks/useExcelPreview.jsx';
import { ATTENDANCE_STATUSES, STATUS_BY_VALUE } from '../lib/constants.js';
import { datesInMonth, formatDate, monthLabel, todayISO, weekdayOf } from '../utils/dateHelpers.js';
import { attendancePercent } from '../utils/salaryCalculator.js';
import { formatPercent } from '../utils/format.js';
import { Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, cx } from '../components/common/ui.jsx';
import { SearchInput, Select } from '../components/common/form.jsx';
import { MonthPicker } from '../components/common/MonthPicker.jsx';
import { Drawer } from '../components/common/Modal.jsx';
import { MonthCalendar, SummaryStrip } from '../components/attendance/MonthCalendar.jsx';
import { AttendancePill, LeavePayPill } from '../components/common/StatusPill.jsx';

export default function AttendanceHistory() {
  const { settings } = useSettings();
  const today = todayISO(settings.timezone);
  const [ty, tm] = today.split('-').map(Number);
  const [params, setParams] = useSearchParams();
  const year = Number(params.get('year')) || ty;
  const month = Number(params.get('month')) || tm;
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(null);

  const { data, loading, error, reload } = useAsync(() => loadMonth(year, month), [year, month]);
  const dates = datesInMonth(year, month);

  const rows = useMemo(() => {
    if (!data) return [];
    const byKey = new Map(data.attendance.map((r) => [`${r.employee_id}|${r.attendance_date}`, r]));
    return data.employees.map((e) => {
      const days = dates.map((d) => {
        const employed = d >= e.joining_date && (!e.employment_end_date || d <= e.employment_end_date);
        return { date: d, employed, future: d > today, row: byKey.get(`${e.id}|${d}`) || null };
      });
      const totals = { present: 0, absent: 0, leave: 0, half_day: 0, weekly_off: 0, holiday: 0, missing: 0 };
      for (const d of days) { if (d.row) totals[d.row.status] += 1; else if (d.employed && !d.future) totals.missing += 1; }
      return { employee: e, days, totals, pct: attendancePercent({ present: totals.present, half: totals.half_day, absent: totals.absent, leave: totals.leave }) };
    });
  }, [data, dates, today]);

  const departments = useMemo(() => [...new Set(rows.map((r) => r.employee.department))].sort(), [rows]);
  const visible = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    if (dept && r.employee.department !== dept) return false;
    if (q && !r.employee.full_name.toLowerCase().includes(q) && !r.employee.employee_code.toLowerCase().includes(q)) return false;
    if (status === 'missing') return r.totals.missing > 0;
    if (status) return r.totals[status] > 0;
    return true;
  });

  const xl = useExcelPreview();
  const attendanceReport = ({ buildAttendanceSheet, filenames }) => ({
    title: `Attendance: ${monthLabel(year, month)}${visible.length < rows.length ? ` (${visible.length} of ${rows.length} employees, as filtered)` : ''}`,
    sheets: [buildAttendanceSheet({ ...data, employees: visible.map((r) => r.employee) }, settings, today)],
    filename: filenames.attendance(year, month)
  });

  const sel = selected ? rows.find((r) => r.employee.id === selected) : null;

  return (
    <div>
      <PageHeader title="Attendance History" description="Month-by-month record for every employee."
        actions={<Button variant="secondary" icon={Eye} onClick={() => xl.preview(attendanceReport)} loading={xl.busy === 'preview'} disabled={!visible.length}>Preview Excel</Button>} />

      <Card className="mb-4 flex flex-wrap items-center gap-2 px-4 py-3">
        <MonthPicker year={year} month={month} maxYear={ty} maxMonth={tm} onChange={(y, m) => setParams({ year: String(y), month: String(m) })} />
        <div className="ml-auto flex flex-wrap gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search employee" className="w-full sm:w-56" />
          <Select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} className="w-auto">
            <option value="">All departments</option>{departments.map((d) => <option key={d}>{d}</option>)}
          </Select>
          <Select aria-label="Has status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto">
            <option value="">Any status</option>
            {ATTENDANCE_STATUSES.map((s) => <option key={s.value} value={s.value}>Has {s.label.toLowerCase()}</option>)}
            <option value="missing">Has unmarked days</option>
          </Select>
        </div>
      </Card>

      <Card>
        {loading && !data ? <LoadingBlock label="Loading month…" />
          : error ? <ErrorState message={error} onRetry={reload} />
          : rows.length === 0 ? <EmptyState icon={CalendarRange} title={`No one was employed in ${monthLabel(year, month)}`} />
          : visible.length === 0 ? <EmptyState title="No employees match these filters" />
          : (
            <div className="scroll-thin overflow-x-auto">
              <table className="border-separate border-spacing-0 text-xs">
                <thead>
                  <tr className="text-slate-500">
                    <th className="sticky left-0 z-10 min-w-40 border-b border-slate-200 bg-slate-50 py-2 pl-4 pr-3 text-left font-medium">Employee</th>
                    {dates.map((d) => (
                      <th key={d} className={cx('min-w-6 border-b border-slate-200 px-0 py-2 text-center font-medium', weekdayOf(d) === 0 && 'text-rose-400')}>
                        <span className="block">{Number(d.slice(8))}</span><span className="block text-[10px] font-normal">{formatDate(d, 'EEEEE')}</span>
                      </th>
                    ))}
                    {['P', 'A', 'L', 'H', 'W', 'O', '?', '%'].map((h) => <th key={h} className="min-w-8 border-b border-l border-slate-200 bg-slate-50 px-1 py-2 text-center font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ employee: e, days, totals, pct }) => (
                    <tr key={e.id} className="group">
                      <td className="sticky left-0 z-10 border-b border-slate-100 bg-white py-1.5 pl-4 pr-3 group-hover:bg-slate-50">
                        <button type="button" onClick={() => setSelected(e.id)} className="text-left">
                          <span className="block max-w-40 truncate text-sm font-medium text-slate-900 hover:text-brand-700">{e.full_name}</span>
                          <span className="text-[11px] text-slate-500">{e.employee_code} · {e.department}</span>
                        </button>
                      </td>
                      {days.map((d) => {
                        const s = d.row ? STATUS_BY_VALUE[d.row.status] : null;
                        return (
                          <td key={d.date} className="border-b border-slate-100 p-0.5 text-center group-hover:bg-slate-50"
                            title={`${formatDate(d.date, 'EEE d MMM')}: ${!d.employed ? 'not employed' : s ? s.label + (d.row.remarks ? ` · ${d.row.remarks}` : '') : d.future ? '' : 'not marked'}`}>
                            <span className={cx('mx-auto grid size-5 place-items-center rounded text-[10px] font-semibold',
                              !d.employed ? 'text-slate-200' : s ? s.cell : d.future ? '' : 'text-amber-600 ring-1 ring-inset ring-amber-300')}>
                              {!d.employed ? '–' : s ? s.short : d.future ? '' : '?'}
                            </span>
                          </td>
                        );
                      })}
                      {['present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday', 'missing'].map((k) => (
                        <td key={k} className={cx('border-b border-l border-slate-100 bg-slate-50/50 px-1 text-center font-semibold tabular-nums', k === 'missing' && totals.missing ? 'text-amber-700' : 'text-slate-700')}>{totals[k]}</td>
                      ))}
                      <td className="border-b border-l border-slate-100 bg-slate-50/50 px-1.5 text-center tabular-nums text-slate-600">{pct === null ? '—' : Math.round(pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {data && visible.length > 0 && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500">
            {ATTENDANCE_STATUSES.map((s) => <span key={s.value} className="inline-flex items-center gap-1"><span className={cx('grid size-4 place-items-center rounded text-[9px] font-bold', s.cell)}>{s.short}</span>{s.label}</span>)}
            <span>? Not marked · – Not employed · % attendance</span>
          </div>
        )}
      </Card>

      {xl.element}
      <Drawer open={Boolean(sel)} onClose={() => setSelected(null)} width="max-w-2xl" title={sel?.employee.full_name || ''}
        description={sel && <>{sel.employee.employee_code} · {sel.employee.department} · {monthLabel(year, month)} · Attendance {formatPercent(sel.pct)}</>}
        footer={sel && <Link to={`/employees/${sel.employee.id}`}><Button variant="secondary">Open profile</Button></Link>}>
        {sel && (
          <div className="space-y-5">
            <SummaryStrip rows={sel.days.filter((d) => d.row).map((d) => d.row)} missing={sel.totals.missing} />
            <MonthCalendar year={year} month={month} rows={sel.days.filter((d) => d.row).map((d) => d.row)} employee={sel.employee} today={today} />
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500"><th className="py-2 font-medium">Date</th><th className="py-2 font-medium">Status</th><th className="py-2 font-medium">Remarks</th></tr></thead>
              <tbody>{sel.days.filter((d) => d.employed && !d.future).map((d) => (
                <tr key={d.date} className="border-b border-slate-50">
                  <td className="py-1.5 text-slate-600">{formatDate(d.date, 'EEE, d MMM')}</td>
                  <td className="py-1.5"><span className="inline-flex gap-1"><AttendancePill status={d.row?.status} />{d.row?.status === 'leave' && <LeavePayPill value={d.row.leave_pay_status} />}</span></td>
                  <td className="py-1.5 text-xs text-slate-500">{d.row?.remarks || ''}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Drawer>
    </div>
  );
}
