import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS } from '../../utils/dateHelpers.js';
import { IconButton } from './ui.jsx';

/** Month + year selector with previous/next arrows. */
export function MonthPicker({ year, month, onChange, maxYear, maxMonth, minYear = 2020 }) {
  const years = [];
  for (let y = maxYear; y >= minYear; y -= 1) years.push(y);
  const atMax = year > maxYear || (year === maxYear && month >= maxMonth);
  const go = (delta) => {
    let m = month + delta; let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    if (y > maxYear || (y === maxYear && m > maxMonth) || y < minYear) return;
    onChange(y, m);
  };
  const sel = 'h-9 rounded-lg border-0 bg-white px-2.5 text-sm font-medium text-slate-800 ring-1 ring-inset ring-slate-300 hover:ring-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-600';
  return (
    <div className="flex items-center gap-1.5">
      <IconButton icon={ChevronLeft} label="Previous month" onClick={() => go(-1)} disabled={year === minYear && month === 1} />
      <select aria-label="Month" className={sel} value={month}
        onChange={(e) => { const m = Number(e.target.value); onChange(year === maxYear && m > maxMonth ? year - 1 : year, m); }}>
        {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
      </select>
      <select aria-label="Year" className={sel} value={year}
        onChange={(e) => { const y = Number(e.target.value); onChange(y, y === maxYear ? Math.min(month, maxMonth) : month); }}>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      <IconButton icon={ChevronRight} label="Next month" onClick={() => go(1)} disabled={atMax} />
    </div>
  );
}
