import { ATTENDANCE_STATUSES, STATUS_BY_VALUE } from '../../lib/constants.js';
import { datesInMonth, formatDate, weekdayOf } from '../../utils/dateHelpers.js';
import { cx } from '../common/ui.jsx';

/** Calendar grid of one employee's month. Days outside employment are greyed out. */
export function MonthCalendar({ year, month, rows, employee, today }) {
  const byDate = new Map(rows.map((r) => [r.attendance_date, r]));
  const dates = datesInMonth(year, month);
  const lead = weekdayOf(dates[0]);
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-slate-400">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-1.5">
        {Array.from({ length: lead }, (_, i) => <div key={`lead-${i}`} />)}
        {dates.map((d) => {
          const r = byDate.get(d);
          const s = r ? STATUS_BY_VALUE[r.status] : null;
          const outside = employee && (d < employee.joining_date || (employee.employment_end_date && d > employee.employment_end_date));
          const future = today && d > today;
          return (
            <div key={d} title={r ? `${formatDate(d, 'EEE d MMM')}: ${s.label}${r.remarks ? ` · ${r.remarks}` : ''}` : formatDate(d, 'EEE d MMM')}
              className={cx('flex aspect-square min-h-11 flex-col items-center justify-center rounded-lg text-xs ring-1 ring-inset',
                outside || future ? 'bg-slate-50 text-slate-300 ring-slate-100'
                  : s ? cx(s.cell, 'ring-transparent') : 'bg-white text-amber-700 ring-amber-300 ring-dashed')}>
              <span className="font-semibold tabular-nums">{Number(d.slice(8))}</span>
              <span className="text-[10px] font-medium">{outside ? '' : future ? '' : s ? s.short : '?'}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
        {ATTENDANCE_STATUSES.map((st) => <span key={st.value} className="inline-flex items-center gap-1"><span className={cx('size-2 rounded-sm', st.dot)} />{st.short} {st.label}</span>)}
        <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm ring-1 ring-amber-400" />? Not marked</span>
      </div>
    </div>
  );
}

/** Totals for a list of attendance rows. */
export function summarize(rows) {
  const s = { present: 0, absent: 0, leave: 0, half_day: 0, weekly_off: 0, holiday: 0 };
  for (const r of rows) s[r.status] = (s[r.status] || 0) + 1;
  return s;
}

export function SummaryStrip({ rows, missing }) {
  const s = summarize(rows);
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
      {ATTENDANCE_STATUSES.map((st) => (
        <div key={st.value} className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className={cx('size-1.5 rounded-full', st.dot)} />{st.label}</p>
          <p className="text-lg font-semibold tabular-nums text-slate-900">{s[st.value]}</p>
        </div>
      ))}
      <div className={cx('rounded-lg border px-3 py-2', missing ? 'border-amber-200 bg-amber-50' : 'border-slate-100 bg-slate-50/60')}>
        <p className="text-[11px] text-slate-500">Not marked</p>
        <p className={cx('text-lg font-semibold tabular-nums', missing ? 'text-amber-700' : 'text-slate-900')}>{missing ?? 0}</p>
      </div>
    </div>
  );
}
