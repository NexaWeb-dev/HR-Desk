import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, CircleDollarSign, Eye, History, ListChecks, Users, Wallet } from 'lucide-react';
import { loadMonth, buildPayrollLines } from '../services/reportService.js';
import { payrollService } from '../services/payrollService.js';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useExcelPreview } from '../hooks/useExcelPreview.jsx';
import { formatINR } from '../utils/format.js';
import { monthLabel, todayISO } from '../utils/dateHelpers.js';
import { Alert, Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, StatCard, cx } from '../components/common/ui.jsx';
import { SearchInput, Select } from '../components/common/form.jsx';
import { MonthPicker } from '../components/common/MonthPicker.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { PayrollStatePill } from '../components/common/StatusPill.jsx';
import { PayrollBreakdown } from '../components/payroll/PayrollBreakdown.jsx';
import { ReopenDialog } from '../components/payroll/ReopenDialog.jsx';

export default function Payroll() {
  const { settings, divisor } = useSettings();
  const today = todayISO(settings.timezone);
  const [ty, tm] = today.split('-').map(Number);
  const [params, setParams] = useSearchParams();
  const year = Number(params.get('year')) || ty;
  const month = Number(params.get('month')) || tm;
  const setPeriod = (y, m) => setParams({ year: String(y), month: String(m) });
  const [tab, setTab] = useState('review');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [reopenLine, setReopenLine] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await loadMonth(year, month)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [year, month]);
  useEffect(() => { load(); }, [load]);

  const lines = useMemo(() => (data ? buildPayrollLines(data, divisor) : []), [data, divisor]);
  const departments = useMemo(() => [...new Set(lines.map((l) => l.employee.department))].sort(), [lines]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lines.filter((l) => {
      if (dept && l.employee.department !== dept) return false;
      if (stateFilter === 'attention' && !['incomplete', 'leave_pending', 'negative'].includes(l.state)) return false;
      if (stateFilter && stateFilter !== 'attention' && l.state !== stateFilter) return false;
      if (q && !l.employee.full_name.toLowerCase().includes(q) && !l.employee.employee_code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [lines, search, dept, stateFilter]);

  const stats = useMemo(() => {
    const s = { finalized: 0, ready: 0, incomplete: 0, leave_pending: 0, negative: 0, net: 0, netFinal: 0, earned: 0 };
    for (const l of lines) { s[l.state] = (s[l.state] || 0) + 1; s.net += l.calc.net_salary; s.earned += l.calc.earned_to_date; if (l.state === 'finalized') s.netFinal += l.calc.net_salary; }
    s.net = Math.round(s.net * 100) / 100; s.netFinal = Math.round(s.netFinal * 100) / 100; s.earned = Math.round(s.earned * 100) / 100;
    return s;
  }, [lines]);
  const readyIds = lines.filter((l) => l.state === 'ready').map((l) => l.employee.id);
  const attention = stats.incomplete + stats.leave_pending + stats.negative;
  const selected = lines.find((l) => l.employee.id === selectedId) || null;

  const finalizeAll = async () => {
    setFinalizing(true);
    try {
      const n = await payrollService.finalize(year, month, readyIds);
      toast.success(`Finalized ${n} ${n === 1 ? 'salary' : 'salaries'} for ${monthLabel(year, month)}`);
      setConfirmAll(false);
      await load();
    } catch (e) { toast.error('Payroll was not finalized', { description: e.message }); }
    finally { setFinalizing(false); }
  };

  const xl = useExcelPreview();
  const payrollReport = ({ buildPayrollSheet, filenames }) => {
    const sheet = buildPayrollSheet({ year, month, lines }, settings);
    return { title: `Monthly payroll: ${monthLabel(year, month)}`, sheets: [sheet], filename: filenames.payroll(year, month, sheet.allFinal), final: sheet.allFinal };
  };

  return (
    <div>
      <PageHeader title="Payroll" description="Fixed 30-day method: daily salary = monthly salary ÷ 30. Every deduction is explained per employee."
        actions={<div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {[['review', 'Monthly review', ListChecks], ['history', 'Finalized history', History]].map(([k, label, Icon]) => (
            <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k}
              className={cx('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium', tab === k ? 'bg-white text-slate-900 ring-1 ring-slate-200' : 'text-slate-600 hover:text-slate-900')}>
              <Icon className="size-4" />{label}
            </button>
          ))}
        </div>} />

      {tab === 'history' ? <PayrollHistory onOpen={(y, m) => { setPeriod(y, m); setTab('review'); }} /> : (
        <>
          <Card className="mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
            <MonthPicker year={year} month={month} maxYear={ty} maxMonth={tm} onChange={setPeriod} />
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="secondary" icon={Eye} onClick={() => xl.preview(payrollReport)} loading={xl.busy === 'preview'} disabled={!lines.length}>Preview Excel</Button>
              <Button variant="success" icon={CheckCircle2} onClick={() => setConfirmAll(true)} disabled={!readyIds.length}>
                Finalize {readyIds.length ? `${readyIds.length} ready` : 'ready'}
              </Button>
            </div>
          </Card>

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Employees on payroll" value={lines.length} icon={Users} loading={loading} />
            <StatCard label="Finalized" value={stats.finalized} icon={CheckCircle2} tone="green" loading={loading} />
            <StatCard label="Ready to finalize" value={stats.ready} icon={ListChecks} tone="blue" loading={loading} />
            <StatCard label="Needs attention" value={attention} icon={AlertTriangle} tone={attention ? 'amber' : 'slate'} loading={loading}
              hint={attention ? `${stats.incomplete} incomplete · ${stats.leave_pending} leave pending` : 'Nothing to resolve'} />
            <StatCard label={stats.finalized === lines.length && lines.length ? 'Total payroll (final)' : 'Total payroll (preview)'} value={formatINR(stats.net)} icon={Wallet} tone="violet" loading={loading}
              hint={`${formatINR(stats.earned)} earned till date`} />
          </div>

          {attention > 0 && !loading && (
            <Alert className="mb-4" title={`${attention} ${attention === 1 ? 'salary needs' : 'salaries need'} attention before finalizing`}
              action={<Button size="sm" variant="secondary" onClick={() => setStateFilter('attention')}>Show them</Button>}>
              {stats.incomplete > 0 && <span>{stats.incomplete} with unmarked attendance days. </span>}
              {stats.leave_pending > 0 && <span>{stats.leave_pending} with leave days awaiting a paid/unpaid decision (not deducted). </span>}
              {stats.negative > 0 && <span>{stats.negative} with deductions larger than the salary.</span>}
            </Alert>
          )}

          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
              <SearchInput value={search} onChange={setSearch} placeholder="Search employee" className="w-full sm:w-60" />
              <Select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} className="w-auto">
                <option value="">All departments</option>{departments.map((d) => <option key={d}>{d}</option>)}
              </Select>
              <Select aria-label="Payroll status" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="w-auto">
                <option value="">All statuses</option><option value="attention">Needs attention</option><option value="ready">Ready</option>
                <option value="finalized">Finalized</option><option value="incomplete">Incomplete attendance</option><option value="leave_pending">Leave policy pending</option>
              </Select>
              <span className="ml-auto text-xs text-slate-500">Click a row to see the full calculation</span>
            </div>
            {loading && !data ? <LoadingBlock label="Calculating payroll…" />
              : error ? <ErrorState message={error} onRetry={load} />
              : lines.length === 0 ? <EmptyState icon={CircleDollarSign} title={`No one was employed in ${monthLabel(year, month)}`} description="Employees appear here for every month between their joining date and last working day." />
              : visible.length === 0 ? <EmptyState title="No salaries match these filters" action={<Button variant="secondary" onClick={() => { setSearch(''); setDept(''); setStateFilter(''); }}>Clear filters</Button>} />
              : (
                <div className="scroll-thin overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-right text-xs text-slate-500">
                        <th className="py-2.5 pl-4 pr-2.5 text-left font-medium">ID</th>
                        <th className="py-2.5 pr-2.5 text-left font-medium">Employee</th>
                        <th className="py-2.5 pr-2.5 font-medium">Monthly salary</th>
                        <th className="py-2.5 pr-2.5 font-medium">Daily salary</th>
                        <th className="py-2.5 pr-2.5 text-left font-medium" title="Present · Absent · Leave · Half days">Attendance</th>
                        <th className="py-2.5 pr-2.5 font-medium">Absence deductions</th>
                        <th className="py-2.5 pr-2.5 font-medium">Half-day deductions</th>
                        <th className="py-2.5 pr-2.5 font-medium">Other deductions</th>
                        <th className="py-2.5 pr-2.5 font-medium" title="Pay earned for the days marked so far this month">Salary till date</th>
                        <th className="py-2.5 pr-2.5 font-medium">Final payable</th>
                        <th className="py-2.5 pr-4 text-left font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((l) => {
                        const c = l.calc;
                        return (
                          <tr key={l.employee.id} tabIndex={0} onClick={() => setSelectedId(l.employee.id)} onKeyDown={(e) => e.key === 'Enter' && setSelectedId(l.employee.id)}
                            className="cursor-pointer border-b border-slate-100 text-right tabular-nums transition-colors last:border-0 hover:bg-slate-50 focus:bg-brand-50/60 focus:outline-none">
                            <td className="py-2.5 pl-4 pr-2.5 text-left font-mono text-xs text-slate-500">{l.employee.employee_code}</td>
                            <td className="py-2.5 pr-2.5 text-left"><span className="whitespace-nowrap font-medium text-slate-900">{l.employee.full_name}</span><span className="block text-xs text-slate-500">{l.employee.department}{!c.full_month && ` · ${c.eligible_days} days employed`}</span></td>
                            <td className="py-2.5 pr-2.5">{formatINR(c.base_salary)}</td>
                            <td className="py-2.5 pr-2.5 text-slate-600">{formatINR(c.daily_salary)}</td>
                            <td className="py-2.5 pr-2.5 text-left">
                              <span className="inline-flex items-center gap-2.5 whitespace-nowrap text-xs" title={`${c.present_days} present · ${c.absent_days} absent · ${c.leave_days} leave · ${c.half_days} half days`}>
                                <span><b className="font-semibold text-slate-900">{c.present_days}</b> <span className="text-emerald-700">P</span></span>
                                <span className={c.absent_days ? 'text-rose-600' : 'text-slate-400'}><b className="font-semibold">{c.absent_days}</b> A</span>
                                <span className={cx('inline-flex items-center gap-0.5', c.pending_leave_days ? 'font-medium text-amber-700' : c.leave_days ? 'text-blue-700' : 'text-slate-400')}>
                                  {c.pending_leave_days ? <AlertTriangle className="size-3.5 text-amber-500" aria-label="Leave policy pending" /> : null}<b className="font-semibold">{c.leave_days}</b> L{c.pending_leave_days ? '*' : ''}
                                </span>
                                <span className={c.half_days ? 'text-amber-700' : 'text-slate-400'}><b className="font-semibold">{c.half_days}</b> H</span>
                              </span>
                            </td>
                            <td className={cx('py-2.5 pr-2.5', c.unpaid_deduction ? 'text-rose-600' : 'text-slate-400')}>{formatINR(c.unpaid_deduction)}</td>
                            <td className={cx('py-2.5 pr-2.5', c.half_day_deduction ? 'text-rose-600' : 'text-slate-400')}>{formatINR(c.half_day_deduction)}</td>
                            <td className="py-2.5 pr-2.5">{formatINR(c.other_deductions)}</td>
                            <td className="py-2.5 pr-2.5 text-brand-700">{formatINR(c.earned_to_date)}<span className="block text-[11px] text-slate-400">{c.earned_days} {c.earned_days === 1 ? 'day' : 'days'}</span></td>
                            <td className="py-2.5 pr-2.5 font-semibold text-brand-700">{formatINR(c.net_salary)}</td>
                            <td className="py-2.5 pr-4 text-left">
                              <PayrollStatePill state={l.state} reopened={l.reopened} />
                              {l.state === 'incomplete' && <span className="block text-xs text-rose-600">{c.missing_days} day(s) not marked</span>}
                              {l.state === 'finalized' && l.drifted && <span className="block text-xs text-amber-700">Attendance changed since</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">* Leave awaiting a paid/unpaid decision is not deducted. Salary till date = one day's pay (salary ÷ 30) for each day marked present, weekly off, holiday or paid leave, half for a half day. Absent, unpaid or undecided leave and unmarked days add nothing.</p>
                </div>
              )}
          </Card>
        </>
      )}

      <PayrollBreakdown line={selected} year={year} month={month} attendance={data?.attendance || []} today={today} divisor={divisor}
        onClose={() => setSelectedId(null)} onChanged={load} onReopen={(l) => setReopenLine(l)} />
      {xl.element}
      <ReopenDialog line={reopenLine} onClose={() => setReopenLine(null)} onDone={load} />
      <ConfirmDialog open={confirmAll} onClose={() => setConfirmAll(false)} loading={finalizing} tone="success" onConfirm={finalizeAll}
        title={`Finalize ${readyIds.length} ${readyIds.length === 1 ? 'salary' : 'salaries'}?`} confirmLabel="Finalize"
        message={<>
          <p>Salaries for <b>{monthLabel(year, month)}</b> will be saved as a snapshot. Later attendance edits won't change them unless you reopen the payroll.</p>
          {attention > 0 && <p className="mt-2 text-amber-700">{attention} other {attention === 1 ? 'salary needs' : 'salaries need'} attention and will not be finalized.</p>}
        </>} />
    </div>
  );
}

function PayrollHistory({ onOpen }) {
  const { data, loading, error, reload } = useAsync(() => payrollService.finalizedHistory(), []);
  const months = useMemo(() => {
    const map = new Map();
    for (const p of data || []) {
      const k = `${p.year}-${p.month}`;
      if (!map.has(k)) map.set(k, { year: p.year, month: p.month, finalized: 0, reopened: 0, total: 0, last: null });
      const m = map.get(k);
      if (p.status === 'finalized') { m.finalized += 1; m.total += Number(p.net_salary); } else m.reopened += 1;
      if (!m.last || p.finalized_at > m.last) m.last = p.finalized_at;
    }
    return [...map.values()];
  }, [data]);

  return (
    <Card>
      {loading && !data ? <LoadingBlock /> : error ? <ErrorState message={error} onRetry={reload} />
        : months.length === 0 ? <EmptyState icon={History} title="No finalized payroll yet" description="Finalized months will be listed here." />
        : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500">
              <th className="px-4 py-2.5 font-medium">Month</th><th className="px-3 py-2.5 text-right font-medium">Salaries finalized</th>
              <th className="px-3 py-2.5 text-right font-medium">Total paid</th><th className="px-3 py-2.5 font-medium">Notes</th><th className="px-4 py-2.5" />
            </tr></thead>
            <tbody>{months.map((m) => (
              <tr key={`${m.year}-${m.month}`} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2.5 font-medium text-slate-900">{monthLabel(m.year, m.month)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{m.finalized}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatINR(Math.round(m.total * 100) / 100)}</td>
                <td className="px-3 py-2.5 text-xs text-amber-700">{m.reopened ? `${m.reopened} reopened` : ''}</td>
                <td className="px-4 py-2.5 text-right"><Button size="sm" variant="secondary" onClick={() => onOpen(m.year, m.month)}>Open</Button></td>
              </tr>
            ))}</tbody>
          </table>
        )}
    </Card>
  );
}
