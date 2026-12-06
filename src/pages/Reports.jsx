import { useMemo, useState } from 'react';
import { ArrowRight, CalendarRange, Eye, FileCheck2, FileSpreadsheet, FileWarning, UserRound, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { loadMonth, buildPayrollLines } from '../services/reportService.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useExcelPreview } from '../hooks/useExcelPreview.jsx';
import { formatINR } from '../utils/format.js';
import { monthLabel, todayISO } from '../utils/dateHelpers.js';
import { Alert, Button, Card, ErrorState, LoadingBlock, PageHeader } from '../components/common/ui.jsx';
import { Select } from '../components/common/form.jsx';
import { MonthPicker } from '../components/common/MonthPicker.jsx';

export default function Reports() {
  const { settings, divisor } = useSettings();
  const today = todayISO(settings.timezone);
  const [ty, tm] = today.split('-').map(Number);
  const [period, setPeriod] = useState({ year: ty, month: tm });
  const xl = useExcelPreview();
  const { data, loading, error, reload } = useAsync(() => loadMonth(period.year, period.month), [period.year, period.month]);

  const info = useMemo(() => {
    if (!data) return null;
    const lines = buildPayrollLines(data, divisor);
    const finalized = lines.filter((l) => l.state === 'finalized').length;
    const issues = lines.filter((l) => ['incomplete', 'leave_pending', 'negative'].includes(l.state)).length;
    const net = Math.round(lines.reduce((s, l) => s + l.calc.net_salary, 0) * 100) / 100;
    return { lines, finalized, issues, net, allFinal: lines.length > 0 && finalized === lines.length };
  }, [data, divisor]);

  /** Same builder for preview and download, so the preview is exactly the file. */
  const report = (kind) => ({ buildAttendanceSheet, buildPayrollSheet, buildSummarySheet, filenames }) => {
    const { year, month } = period;
    const label = monthLabel(year, month);
    if (kind === 'attendance') {
      return { title: `Monthly attendance: ${label}`, sheets: [buildAttendanceSheet(data, settings, today)], filename: filenames.attendance(year, month) };
    }
    const p = buildPayrollSheet({ year, month, lines: info.lines }, settings);
    if (kind === 'payroll') {
      return { title: `Monthly payroll: ${label}`, sheets: [p], filename: filenames.payroll(year, month, p.allFinal), final: p.allFinal };
    }
    const a = buildAttendanceSheet(data, settings, today);
    return { title: `Complete monthly report: ${label}`, sheets: [buildSummarySheet({ year, month }, settings, a, p), a, p], filename: filenames.complete(year, month, p.allFinal), final: p.allFinal };
  };
  const cardProps = (kind) => ({
    onPreview: () => xl.preview(report(kind), `preview-${kind}`),
    onDownload: () => xl.download(report(kind), `download-${kind}`),
    previewing: xl.busy === `preview-${kind}`,
    downloading: xl.busy === `download-${kind}`
  });

  const label = monthLabel(period.year, period.month);
  return (
    <div>
      <PageHeader title="Reports" description="Preview and download Excel reports for any month." />
      <Card className="mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
        <MonthPicker year={period.year} month={period.month} maxYear={ty} maxMonth={tm} onChange={(year, month) => setPeriod({ year, month })} />
        {info && <p className="ml-auto text-sm text-slate-500">{info.lines.length} employees · {info.finalized} finalized · {formatINR(info.net)} {info.allFinal ? 'total' : 'preview total'}</p>}
      </Card>

      {loading && !data ? <LoadingBlock /> : error ? <Card><ErrorState message={error} onRetry={reload} /></Card> : (
        <>
          {info.allFinal
            ? <Alert tone="success" icon={FileCheck2} className="mb-4" title={`Payroll for ${label} is final`}>Payroll and complete reports will be labelled FINAL.</Alert>
            : info.lines.length > 0 && (
              <Alert tone="warning" icon={FileWarning} className="mb-4" title={`Payroll for ${label} is not final`}>
                {info.lines.length - info.finalized} of {info.lines.length} salaries are not finalized{info.issues ? ` (${info.issues} with unresolved attendance or leave)` : ''}.
                Payroll files will be labelled <b>PREVIEW, NOT FINAL</b> in the file name, the title and on every preview row.
              </Alert>
            )}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <ReportCard icon={CalendarRange} title="Monthly attendance" {...cardProps('attendance')} disabled={!data.employees.length}
              points={['Every date of the month, colour coded', 'Present, absent, leave, half day, weekly off and holiday totals', 'Attendance % per employee', 'Unmarked days flagged']} />
            <ReportCard icon={Wallet} title="Monthly payroll" {...cardProps('payroll')} disabled={!info.lines.length}
              badge={info.allFinal ? 'Final' : 'Preview'}
              points={['Base and daily salary, days employed', 'Unpaid, half-day and other deductions', 'Allowances and final net salary', 'Totals and payroll status per employee']} />
            <ReportCard icon={FileSpreadsheet} title="Complete monthly report" {...cardProps('complete')} disabled={!info.lines.length}
              badge={info.allFinal ? 'Final' : 'Preview'}
              points={['Summary sheet with totals', 'Attendance sheet', 'Payroll sheet', 'One workbook for accounts']} />
            <EmployeeRecordsCard employees={data.employees} />
          </div>
        </>
      )}
      {xl.element}
    </div>
  );
}

function ReportCard({ icon: Icon, title, points, onPreview, onDownload, previewing, downloading, disabled, badge }) {
  return (
    <Card className="card-lift flex flex-col p-5">
      <div className="flex items-center justify-between">
        <span className="grid size-9 place-items-center rounded-lg bg-sage-soft text-brand-700 ring-1 ring-inset ring-brand-100"><Icon className="size-[18px]" /></span>
        {badge && <span className={`rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badge === 'Final' ? 'bg-emerald-50 text-emerald-700 ring-emerald-500/25' : 'bg-amber-50 text-amber-700 ring-amber-500/30'}`}>{badge}</span>}
      </div>
      <h2 className="mt-4 text-sm font-semibold text-slate-900">{title}</h2>
      <ul className="mt-2 flex-1 space-y-1.5 text-sm text-slate-600">{points.map((p) => <li key={p} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-slate-400" />{p}</li>)}</ul>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={Eye} loading={previewing} disabled={disabled} onClick={onPreview}>Preview</Button>
        <Button icon={FileSpreadsheet} loading={downloading} disabled={disabled} onClick={onDownload}>Download</Button>
      </div>
    </Card>
  );
}

/** Employee-wise records live on each employee's profile (attendance calendar and payroll history). */
function EmployeeRecordsCard({ employees }) {
  const navigate = useNavigate();
  const [id, setId] = useState('');
  const sorted = useMemo(() => [...employees].sort((a, b) => a.full_name.localeCompare(b.full_name)), [employees]);
  return (
    <Card className="card-lift flex flex-col p-5">
      <span className="grid size-9 place-items-center rounded-lg bg-sage-soft text-brand-700 ring-1 ring-inset ring-brand-100"><UserRound className="size-[18px]" /></span>
      <h2 className="mt-4 text-sm font-semibold text-slate-900">Employee-wise records</h2>
      <p className="mt-2 text-sm text-slate-600">Salary and attendance for any date range, plus the day-by-day calendar and payroll history.</p>
      <div className="mt-auto pt-5">
        <Select aria-label="Employee" value={id} onChange={(e) => setId(e.target.value)} disabled={!sorted.length}>
          <option value="">Choose an employee…</option>
          {sorted.map((e) => <option key={e.id} value={e.id}>{e.full_name} · {e.employee_code}</option>)}
        </Select>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={!id} onClick={() => navigate(`/employees/${id}`)}>Records</Button>
          <Button disabled={!id} onClick={() => navigate(`/employees/${id}?tab=period`)}>Salary for a period <ArrowRight className="size-4" /></Button>
        </div>
      </div>
    </Card>
  );
}
