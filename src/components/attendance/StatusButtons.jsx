import { memo } from 'react';
import { cx } from '../common/ui.jsx';

/** One-click status buttons for a single employee row. */
export const StatusButtons = memo(function StatusButtons({ value, statuses, onChange, disabled, name }) {
  return (
    <div role="radiogroup" aria-label={`Attendance for ${name}`} className="flex flex-wrap gap-1">
      {statuses.map((s) => {
        const active = value === s.value;
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            title={`${s.label} (${s.key.toUpperCase()})`}
            onClick={() => onChange(s.value)}
            className={cx(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium ring-1 ring-inset transition-all duration-100 disabled:opacity-50',
              active ? cx(s.active, 'shadow-sm') : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 hover:ring-slate-300'
            )}
          >
            <span className={cx('size-1.5 rounded-full', active ? 'bg-white/90' : s.dot)} aria-hidden />
            <span className="hidden 2xl:inline">{s.label}</span>
            <span className="2xl:hidden">{s.short}</span>
          </button>
        );
      })}
    </div>
  );
});
