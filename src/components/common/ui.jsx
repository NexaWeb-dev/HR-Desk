import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

const VARIANTS = {
  primary: 'bg-brand-600 text-white shadow-[0_1px_2px_rgba(12,52,44,.18)] hover:bg-forest active:bg-brand-800 active:bg-none disabled:opacity-50 disabled:hover:bg-none',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300 hover:text-slate-900 disabled:text-slate-400 disabled:hover:bg-white',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:text-slate-300',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50',
  success: 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50'
};
const SIZES = { sm: 'h-8 px-2.5 text-xs gap-1.5', md: 'h-9 px-3.5 text-sm gap-2', lg: 'h-10 px-4 text-sm gap-2' };

export function Button({ variant = 'primary', size = 'md', loading = false, icon: Icon, className, children, disabled, ...props }) {
  return (
    <button
      type="button"
      className={cx('inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-200 disabled:cursor-not-allowed', VARIANTS[variant], SIZES[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, ...props }) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cx('inline-grid size-8 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 disabled:hover:bg-transparent', className)} {...props}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

export function Card({ className, children, ...props }) {
  return <div className={cx('rounded-xl border border-slate-200 bg-white', className)} {...props}>{children}</div>;
}

export function CardHeader({ title, description, actions, className }) {
  return (
    <div className={cx('flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5', className)}>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({ className, children, dot }) {
  return (
    <span className={cx('inline-flex h-[22px] items-center gap-1.5 rounded px-2 text-xs font-medium ring-1 ring-inset whitespace-nowrap', className)}>
      {dot && <span className={cx('size-1.5 rounded-full', dot)} aria-hidden />}
      {children}
    </span>
  );
}

export function Spinner({ className }) {
  return <Loader2 className={cx('size-5 animate-spin text-slate-400', className)} aria-label="Loading" />;
}

/** Skeleton placeholder: a few shimmering rows instead of a bare spinner. */
export function LoadingBlock({ label = 'Loading…', className, rows = 4 }) {
  return (
    <div className={cx('space-y-3 px-5 py-6', className)} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="skeleton h-4 w-40 rounded" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton size-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-1.5"><div className="skeleton h-3 rounded" style={{ width: `${70 - i * 9}%` }} /><div className="skeleton h-2.5 w-1/4 rounded" /></div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-3 grid size-11 place-items-center rounded-xl bg-sage-soft text-brand-600 ring-1 ring-inset ring-brand-100"><Icon className="size-5" aria-hidden /></div>
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)} role="alert">
      <div className="mb-3 grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-100"><AlertTriangle className="size-5" aria-hidden /></div>
      <p className="text-sm font-semibold text-slate-800">Couldn't load this data</p>
      <p className="mt-1 max-w-md text-sm text-slate-500">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" icon={RefreshCw} className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Alert({ tone = 'warning', icon: Icon = AlertTriangle, title, children, action, className }) {
  const tones = {
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    danger: 'border-rose-200 bg-rose-50 text-rose-900',
    info: 'border-brand-100 bg-brand-50/70 text-slate-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900'
  };
  const iconTone = { warning: 'text-amber-500', danger: 'text-rose-500', info: 'text-brand-600', success: 'text-emerald-500' };
  return (
    <div className={cx('flex items-start gap-3 rounded-lg border px-4 py-3 text-sm', tones[tone], className)} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon className={cx('mt-0.5 size-4 shrink-0', iconTone[tone])} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// Icon tints for KPI cards. Older tone names map onto the palette.
const STAT_TONES = {
  slate: 'bg-slate-100 text-slate-600',
  brand: 'bg-brand-50 text-brand-700',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-rose-50 text-rose-700',
  blue: 'bg-blue-50 text-blue-700',
  amber: 'bg-amber-50 text-amber-700',
  violet: 'bg-violet-50 text-violet-700'
};
STAT_TONES.cyan = STAT_TONES.brand;
STAT_TONES.indigo = STAT_TONES.brand;

/**
 * Compact KPI card: label, value, optional hint and a small tinted icon.
 * accent: thin forest line on top · highlight: soft sage surface with a lime line (use for one key figure).
 */
export function StatCard({ label, value, hint, icon: Icon, tone = 'slate', loading, accent, highlight }) {
  return (
    <div className={cx('card-lift relative overflow-hidden rounded-xl border px-4 py-3.5', highlight ? 'border-brand-100 bg-sage-soft' : 'border-slate-200 bg-white')}>
      {(accent || highlight) && <span className={cx('absolute inset-x-0 top-0 h-0.5', highlight ? 'bg-lime-accent' : 'bg-forest')} aria-hidden />}
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-slate-500">{label}</p>
        {Icon && <span className={cx('grid size-7 shrink-0 place-items-center rounded-lg', highlight ? 'bg-forest text-lime-400' : STAT_TONES[tone] || STAT_TONES.slate)}><Icon className="size-3.5" aria-hidden /></span>}
      </div>
      {loading ? <div className="skeleton mt-1.5 h-7 w-20 rounded" /> : <p className={cx('mt-1 text-2xl font-semibold tracking-tight tabular-nums', highlight ? 'text-brand-800' : 'text-slate-900')}>{value}</p>}
      {hint && <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const AVATAR_COLORS = ['bg-brand-50 text-brand-800 ring-brand-100', 'bg-slate-100 text-slate-700 ring-slate-200', 'bg-ivory text-forest-900 ring-[#ece9c8]'];
const colorFor = (name = '') => AVATAR_COLORS[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % AVATAR_COLORS.length];

export function Avatar({ name, className }) {
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return <span className={cx('grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold ring-1 ring-inset', colorFor(name), className)} aria-hidden>{initials}</span>;
}
