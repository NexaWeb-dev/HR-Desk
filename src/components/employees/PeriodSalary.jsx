import { useMemo, useState } from 'react';
import { CalendarRange, Eye, Info } from 'lucide-react';
import { attendanceService } from '../../services/attendanceService.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useSettings } from '../../contexts/SettingsContext.jsx';
import { ATTENDANCE_STATUSES, STATUS_BY_VALUE } from '../../lib/constants.js';
import { calculatePeriodSalary } from '../../utils/periodSalary.js';
import { formatINR } from '../../utils/format.js';
import { daysBetween, formatDate, isValidISODate, maxISO, monthBounds, monthLabel, shiftDate } from '../../utils/dateHelpers.js';
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, LoadingBlock, cx } from '../common/ui.jsx';
import { Field, Input, Select } from '../common/form.jsx';
import { Modal } from '../common/Modal.jsx';
import { LeavePayPill } from '../common/StatusPill.jsx';

const MAX_DAYS = 366;

/** Quick ranges, all ending no later than today. */
function presets(today, joining) {
  const [y, m] = today.split('-').map(Number);
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  const three = new Date(y, m - 3, 1);
  const clamp = (from) => maxISO(from, joining);
  return [
    ['This month', clamp(monthBounds(y, m).start), today],
    ['Last month', clamp(monthBounds(prev.y, prev.m).start), monthBounds(prev.y, prev.m).end],
    ['Last 3 months', clamp(`${three.getFullYear()}-${String(three.getMonth() + 1).padStart(2, '0')}-01`), today],
    ['Last 30 days', clamp(shiftDate(today, -29)), today]
  ].filter(([, from, to]) => from <= to);
}

/**
 * Attendance and earned salary for any date range of one employee.
 * from / to live in the URL (?tab=period&from=…&to=…) so a range can be bookmarked or shared.
 */
export function PeriodSalary({ employee, today, from, to, onChange }) {
  const { divisor } = useSettings();
  const invalid = !isValidISODate(from) || !isValidISODate(to) ? 'Choose both dates.'
    : from > to ? 'The start date must be on or before the end date.'
    : daysBetween(from, to) > MAX_DAYS ? `Choose a range of at most ${MAX_DAYS} days.`
    : null;

  const att = useAsync(() => (invalid ? Promise.resolve(null) : attendanceService.forRange(from, to, employee.id)), [employee.id, from, to, invalid]);
  const result = useMemo(() => {
    if (invalid || !att.data) return null;
    return calculatePeriodSalary({ employee, from, to, attendance: att.data, today, divisor });
  }, [invalid, att.data, employee, from, to, today, divisor]);

  return (
    <Card>
      <CardHeader title="Salary for a period" description="Attendance and salary earned between any two dates." />
      <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-5 py-4">
        <Field label="From" className="w-40">{({ id }) => <Input id={id} type="date" value={from} min={employee.joining_date} max={today} onChange={(e) => e.target.value && onChange(e.target.value, to)} />}</Field>
        <Field label="To" className="w-40">{({ id }) => <Input id={id} type="date" value={to} min={from} onChange={(e) => e.target.value && onChange(from, e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-1.5 pb-0.5">
          {presets(today, employee.joining_date).map(([label, f, t]) => (
            <Button key={label} size="sm" variant={from === f && to === t ? 'primary' : 'secondary'} onClick={() => onChange(f, t)}>{label}</Button>
          ))}
        </div>
      </div>

      {invalid ? <div className="p-5"><Alert tone="warning">{invalid}</Alert></div>
        : att.loading && !att.data ? <LoadingBlock label="Loading attendance…" />
        : att.error ? <ErrorState message={att.error} onRetry={att.reload} />
        : !result ? null
        : result.counted_days === 0 ? (
          <EmptyState icon={CalendarRange} title="Nothing to count in this range"
            description={`${employee.full_name} was not employed on these dates, or they are all in the future.`} />
        ) : <PeriodResult r={result} employee={employee} today={today} loading={att.loading} />}
    </Card>
  );
}

function PeriodResult({ r, employee, today, loading }) {
  const c = r.counts;
  const [preview, setPreview] = useState(false);
  const statusCells = [
    ['present', c.present],
    ['absent', c.absent],
    ['leave', c.leave, c.leave ? [c.paid_leave && `${c.paid_leave} paid`, c.unpaid_leave && `${c.unpaid_leave} unpaid`, c.pending_leave && `${c.pending_leave} pending`].filter(Boolean).join(' · ') : null],
    ['half_day', c.half_day],
    ['weekly_off', c.weekly_off],
    ['holiday', c.holiday]
  ];
  const skipped = [];
  if (r.count_from > r.from) skipped.push(`before joining on ${formatDate(employee.joining_date)}`);
  if (employee.employment_end_date && r.count_to < r.to && r.count_to === employee.employment_end_date) skipped.push(`after the last working day (${formatDate(employee.employment_end_date)})`);
  if (r.to > today) skipped.push('after today');

  return (
    <div className={cx('space-y-5 p-5 transition-opacity', loading && 'opacity-60')}>
      <p className="text-sm text-slate-600">
        <span className="font-semibold text-slate-900">{formatDate(r.from, 'd MMM yyyy')} – {formatDate(r.to, 'd MMM yyyy')}</span>
        {' · '}{r.range_days} {r.range_days === 1 ? 'day' : 'days'}
        {r.not_counted_days > 0 && <> · <span className="text-slate-500">{r.counted_days} counted, {r.not_counted_days} not counted ({skipped.join(', ') || 'outside employment'})</span></>}
      </p>

      {/* Salary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative overflow-hidden rounded-xl bg-sage-soft px-4 py-3.5 ring-1 ring-inset ring-brand-100">
          <span className="absolute inset-x-0 top-0 h-0.5 bg-lime-accent" aria-hidden />
          <p className="text-xs font-medium text-brand-700">Salary earned</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-brand-800">{formatINR(r.earned)}</p>
          <p className="mt-0.5 text-xs text-slate-600">{r.paid_days} paid {r.paid_days === 1 ? 'day' : 'days'}</p>
        </div>
        <div className="rounded-xl border border-slate-200 px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Full pay for these days</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{formatINR(r.full_pay)}</p>
          <p className="mt-0.5 text-xs text-slate-500">If every counted day were paid</p>
        </div>
        <div className="rounded-xl border border-slate-200 px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Not paid</p>
          <p className={cx('mt-1 text-2xl font-semibold tracking-tight tabular-nums', r.not_paid > 0 ? 'text-rose-700' : 'text-slate-900')}>{formatINR(r.not_paid)}</p>
          <p className="mt-0.5 text-xs text-slate-500">Absent, unpaid / undecided leave, half days, unmarked</p>
        </div>
      </div>

      {/* Attendance counts */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {statusCells.map(([k, n, sub]) => (
          <div key={k} className="rounded-lg border border-slate-200 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500"><span className={cx('size-1.5 rounded-full', STATUS_BY_VALUE[k].dot)} />{STATUS_BY_VALUE[k].label}</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{n}</p>
            {sub && <p className="truncate text-[11px] text-slate-500" title={sub}>{sub}</p>}
          </div>
        ))}
        <div className={cx('rounded-lg border px-3 py-2.5', c.unmarked ? 'border-amber-200 bg-amber-50' : 'border-slate-200')}>
          <p className="text-[11px] font-medium text-slate-500">Not marked</p>
          <p className={cx('mt-0.5 text-xl font-semibold tabular-nums', c.unmarked ? 'text-amber-700' : 'text-slate-900')}>{c.unmarked}</p>
        </div>
      </div>

      {/* Day by day */}
      <section>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Day by day</h3>
            <p className="text-xs text-slate-500">Each date with its weekday and status. Hover a day for details.</p>
          </div>
          <Button size="sm" variant="secondary" icon={Eye} onClick={() => setPreview(true)}>Preview all details</Button>
        </div>
        <div className="space-y-3">
          {r.months.length > 0 ? groupByMonth(r.days).map(([key, label, list]) => (
            <div key={key}>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <div className="flex flex-wrap gap-1.5">{list.map((d) => <DayTile key={d.date} d={d} />)}</div>
            </div>
          )) : null}
        </div>
        <DayLegend />
      </section>

      {/* Month by month */}
      <div className="scroll-thin overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead><tr className="border-b border-slate-200 text-right">
            <th className="py-2 pl-4 pr-3 text-left">Month</th><th className="py-2 pr-3 text-left">Dates</th>
            {['present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday'].map((k) => <th key={k} className="py-2 pr-3" title={STATUS_BY_VALUE[k].label}>{STATUS_BY_VALUE[k].short}</th>)}
            <th className="py-2 pr-3" title="Not marked">?</th>
            <th className="py-2 pr-3">Daily salary</th><th className="py-2 pr-3">Paid days</th><th className="py-2 pr-4">Earned</th>
          </tr></thead>
          <tbody>
            {r.months.map((m) => (
              <tr key={`${m.year}-${m.month}`} className="border-b border-slate-100 text-right tabular-nums last:border-0">
                <td className="py-2 pl-4 pr-3 text-left font-medium text-slate-900">{monthLabel(m.year, m.month)}</td>
                <td className="py-2 pr-3 text-left text-slate-600">{m.whole_month ? 'Whole month' : `${formatDate(m.from, 'd')}–${formatDate(m.to, 'd MMM')}`}</td>
                {['present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday', 'unmarked'].map((k) => (
                  <td key={k} className={cx('py-2 pr-3', m.counts[k] ? (k === 'absent' ? 'text-rose-600' : k === 'unmarked' ? 'font-medium text-amber-700' : 'text-slate-700') : 'text-slate-300')}>{m.counts[k]}</td>
                ))}
                <td className="py-2 pr-3 text-slate-600">{formatINR(m.daily_salary)}</td>
                <td className="py-2 pr-3 text-slate-700">{m.paid_days}</td>
                <td className="py-2 pr-4 font-semibold text-brand-700">{formatINR(m.earned)}</td>
              </tr>
            ))}
          </tbody>
          {r.months.length > 1 && (
            <tfoot><tr className="border-t border-slate-200 bg-slate-50 text-right font-semibold tabular-nums">
              <td className="py-2 pl-4 pr-3 text-left text-slate-900" colSpan={2}>Total</td>
              {['present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday', 'unmarked'].map((k) => <td key={k} className="py-2 pr-3 text-slate-700">{c[k]}</td>)}
              <td className="py-2 pr-3" /><td className="py-2 pr-3 text-slate-700">{r.paid_days}</td>
              <td className="py-2 pr-4 text-brand-800">{formatINR(r.earned)}</td>
            </tr></tfoot>
          )}
        </table>
      </div>

      <DayDetails open={preview} onClose={() => setPreview(false)} r={r} employee={employee} />

      <div className="flex gap-2.5 rounded-lg bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
        <p>
          A whole month inside the range is paid like monthly payroll. A part of a month earns one day's salary (monthly ÷ 30) for each day marked
          present, weekly off, holiday or paid leave, and half for a half day. Absent, unpaid leave, leave awaiting a decision and unmarked days earn nothing.
          Uses the current monthly salary of <b className="font-semibold text-slate-800">{formatINR(employee.monthly_salary)}</b>; allowances and other deductions
          are monthly and are not included. This is an estimate for checking, not a payslip: finalized monthly payroll stays the official figure.
        </p>
      </div>
    </div>
  );
}

const REASON = { before_joining: 'Before joining', after_leaving: 'After last working day', future: 'Future date' };
const PAY_LABEL = { full: 'Paid', half: 'Half pay', none: 'Not paid' };

function dayTitle(d) {
  const base = formatDate(d.date, 'EEEE, d MMM yyyy');
  if (!d.counted) return `${base}: ${REASON[d.reason]}`;
  if (!d.status) return `${base}: Not marked`;
  const leave = d.status === 'leave' ? ` (${d.leave_pay_status} leave)` : '';
  return `${base}: ${STATUS_BY_VALUE[d.status].label}${leave} · ${PAY_LABEL[d.pay]}${d.remarks ? ` · ${d.remarks}` : ''}`;
}

/** [key, 'October 2026', days[]] for each month in the list. */
function groupByMonth(days) {
  const groups = new Map();
  for (const d of days) {
    const key = d.date.slice(0, 7);
    if (!groups.has(key)) groups.set(key, [key, formatDate(d.date, 'MMMM yyyy'), []]);
    groups.get(key)[2].push(d);
  }
  return [...groups.values()];
}

function DayTile({ d }) {
  const s = d.status ? STATUS_BY_VALUE[d.status] : null;
  const weekend = formatDate(d.date, 'EEE') === 'Sun';
  return (
    <div title={dayTitle(d)}
      className={cx('flex w-[52px] flex-col items-center rounded-lg py-1.5 text-center ring-1 ring-inset',
        !d.counted ? 'bg-slate-50 text-slate-300 ring-slate-100'
          : s ? cx(s.cell, 'ring-transparent')
          : 'bg-white text-amber-700 ring-amber-300 ring-dashed')}>
      <span className={cx('text-[10px] font-medium uppercase', d.counted && !s ? 'text-amber-600' : weekend && d.counted ? 'opacity-90' : 'opacity-75')}>{formatDate(d.date, 'EEE')}</span>
      <span className="text-sm font-semibold leading-tight tabular-nums">{Number(d.date.slice(8))}</span>
      <span className="text-[10px] font-semibold">{!d.counted ? '–' : s ? s.short + (d.status === 'leave' && d.leave_pay_status !== 'paid' ? (d.leave_pay_status === 'unpaid' ? '·U' : '·?') : '') : '?'}</span>
    </div>
  );
}

function DayLegend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
      {ATTENDANCE_STATUSES.map((st) => <span key={st.value} className="inline-flex items-center gap-1"><span className={cx('grid size-4 place-items-center rounded text-[9px] font-bold', st.cell)}>{st.short}</span>{st.label}</span>)}
      <span>L·U unpaid leave · L·? leave pay undecided · ? not marked · – not counted</span>
    </div>
  );
}

const FILTERS = [
  ['', 'All days'],
  ...ATTENDANCE_STATUSES.map((s) => [s.value, s.label]),
  ['unmarked', 'Not marked'],
  ['not_paid', 'Not paid (any reason)']
];

/** Full day-by-day table in a dialog, filterable by status. */
function DayDetails({ open, onClose, r, employee }) {
  const [filter, setFilter] = useState('');
  const counted = r.days.filter((d) => d.counted);
  const rows = counted.filter((d) => !filter
    || (filter === 'unmarked' ? !d.status : filter === 'not_paid' ? d.pay !== 'full' : d.status === filter));
  return (
    <Modal open={open} onClose={onClose} size="lg" title={`${employee.full_name} · day by day`}
      description={`${formatDate(r.from, 'd MMM yyyy')} – ${formatDate(r.to, 'd MMM yyyy')} · ${counted.length} counted ${counted.length === 1 ? 'day' : 'days'}`}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-56">
          {FILTERS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </Select>
        <p className="text-xs text-slate-500">{rows.length} of {counted.length} days</p>
      </div>
      {rows.length === 0 ? <EmptyState title="No days match this filter" /> : (
        <div className="scroll-thin max-h-[55vh] overflow-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead className="sticky top-0 z-10"><tr className="border-b border-slate-200 text-left">
              <th className="py-2 pl-3 pr-3">Date</th><th className="py-2 pr-3">Day</th><th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Pay</th><th className="py-2 pr-3">Remarks</th>
            </tr></thead>
            <tbody>{rows.map((d) => {
              const weekend = formatDate(d.date, 'EEE') === 'Sun';
              return (
                <tr key={d.date} className="border-b border-slate-100 last:border-0">
                  <td className="whitespace-nowrap py-1.5 pl-3 pr-3 tabular-nums text-slate-900">{formatDate(d.date, 'd MMM yyyy')}</td>
                  <td className={cx('py-1.5 pr-3', weekend ? 'font-medium text-slate-700' : 'text-slate-600')}>{formatDate(d.date, 'EEEE')}</td>
                  <td className="py-1.5 pr-3">
                    {d.status
                      ? <span className="inline-flex flex-wrap items-center gap-1"><span className={cx('inline-flex h-[22px] items-center gap-1.5 rounded px-2 text-xs font-medium ring-1 ring-inset', STATUS_BY_VALUE[d.status].pill)}><span className={cx('size-1.5 rounded-full', STATUS_BY_VALUE[d.status].dot)} />{STATUS_BY_VALUE[d.status].label}</span>{d.status === 'leave' && <LeavePayPill value={d.leave_pay_status} />}</span>
                      : <span className="text-xs font-medium text-amber-700">Not marked</span>}
                  </td>
                  <td className={cx('py-1.5 pr-3 text-xs font-medium', d.pay === 'full' ? 'text-emerald-700' : d.pay === 'half' ? 'text-amber-700' : 'text-rose-600')}>{PAY_LABEL[d.pay]}</td>
                  <td className="py-1.5 pr-3 text-xs text-slate-500">{d.remarks || ''}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
