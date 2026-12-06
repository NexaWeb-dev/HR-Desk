import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2 } from 'lucide-react';
import { attendanceService } from '../../services/attendanceService.js';
import { useAsync } from '../../hooks/useAsync.js';
import { STATUS_BY_VALUE } from '../../lib/constants.js';
import { datesInMonth, formatDate, monthBounds, monthLabel } from '../../utils/dateHelpers.js';
import { attendancePercent } from '../../utils/salaryCalculator.js';
import { formatPercent } from '../../utils/format.js';
import { Button, Card, CardHeader, EmptyState, ErrorState, Spinner, cx } from '../common/ui.jsx';
import { MonthPicker } from '../common/MonthPicker.jsx';
import { AttendanceTrend } from './AttendanceTrend.jsx';

const TOTALS = ['present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday'];

/**
 * Daily attendance bars for any month. Defaults to the current month;
 * the month picker loads earlier months from the database.
 */
export function MonthlyAttendanceChart({ today, onMarkToday }) {
  const [ty, tm] = today.split('-').map(Number);
  const [period, setPeriod] = useState({ year: ty, month: tm });
  const { start, end } = monthBounds(period.year, period.month);
  const { data, loading, error, reload } = useAsync(() => attendanceService.forRange(start, end), [start, end]);

  const view = useMemo(() => {
    if (!data) return null;
    const byDate = new Map();
    const totals = Object.fromEntries(TOTALS.map((k) => [k, 0]));
    for (const r of data) {
      if (!byDate.has(r.attendance_date)) byDate.set(r.attendance_date, []);
      byDate.get(r.attendance_date).push(r);
      totals[r.status] += 1;
    }
    const trend = datesInMonth(period.year, period.month).filter((d) => d <= today).map((d) => {
      const row = { day: Number(d.slice(8)), label: formatDate(d, 'EEE, d MMM'), present: 0, absent: 0, leave: 0, half_day: 0 };
      for (const r of byDate.get(d) || []) if (row[r.status] !== undefined) row[r.status] += 1;
      return row;
    });
    const pct = attendancePercent({ present: totals.present, half: totals.half_day, absent: totals.absent, leave: totals.leave });
    const busiest = trend.reduce((best, d) => (d.absent + d.leave > (best?.absent ?? 0) + (best?.leave ?? 0) ? d : best), null);
    return { trend, totals, pct, busiest, hasData: data.length > 0 };
  }, [data, period, today]);

  const isCurrent = period.year === ty && period.month === tm;
  const label = monthLabel(period.year, period.month);

  return (
    <Card>
      <CardHeader
        title={`Attendance analytics · ${label}`}
        description={isCurrent ? 'Employees per status each day this month' : 'Employees per status each day'}
        actions={<div className="flex items-center gap-2">
          {loading && data && <Spinner className="size-4" />}
          <MonthPicker year={period.year} month={period.month} maxYear={ty} maxMonth={tm} onChange={(year, month) => setPeriod({ year, month })} />
        </div>} />
      <div className="px-3 pb-2 pt-4">
        {error ? <ErrorState message={error} onRetry={reload} />
          : !view ? <div className="grid h-[248px] place-items-center"><Spinner /></div>
          : view.hasData ? (
            <div className={cx('transition-opacity', loading && 'opacity-50')}>
              <AttendanceTrend data={view.trend} />
            </div>
          ) : (
            <EmptyState icon={CalendarCheck2} title={`No attendance recorded in ${label}`}
              action={isCurrent && onMarkToday ? <Button size="sm" onClick={onMarkToday}>Mark today's attendance</Button> : null} />
          )}
      </div>
      {view?.hasData && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
          {TOTALS.map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={cx('size-2 rounded-sm', STATUS_BY_VALUE[k].dot)} />
              {STATUS_BY_VALUE[k].label} <b className="font-semibold tabular-nums text-slate-900">{view.totals[k]}</b>
            </span>
          ))}
          <span className="ml-auto inline-flex items-center gap-3">
            <span>Attendance <b className="font-semibold text-slate-900">{formatPercent(view.pct)}</b></span>
            <Link to={`/attendance/history?year=${period.year}&month=${period.month}`} className="font-medium text-brand-700 hover:underline">Month view</Link>
          </span>
        </div>
      )}
    </Card>
  );
}
