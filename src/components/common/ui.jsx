import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

const VARIANTS = {
  primary: 'bg-gradient-to-r from-brand-600 to-violet-600 text-white shadow-sm shadow-brand-600/25 hover:from-brand-700 hover:to-violet-700 disabled:opacity-50',
  secondary: 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 shadow-sm hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:text-slate-300',
  danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700 disabled:bg-rose-600/50',
  success: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-600/25 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50'
};
const SIZES = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-9 px-3.5 text-sm gap-2', lg: 'h-10 px-4 text-sm gap-2' };

export function Button({ variant = 'primary', size = 'md', loading = false, icon: Icon, className, children, disabled, ...props }) {
  return (
    <button
      type="button"
      className={cx('inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed', VARIANTS[variant], SIZES[size], className)}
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
      className={cx('inline-grid size-8 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40 disabled:hover:bg-transparent', className)} {...props}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

export function Card({ className, children, ...props }) {
  return <div className={cx('rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04)]', className)} {...props}>{children}</div>;
}

export function CardHeader({ title, description, actions, className }) {
  return (
    <div className={cx('flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4', className)}>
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({ className, children, dot }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap', className)}>
      {dot && <span className={cx('size-1.5 rounded-full', dot)} aria-hidden />}
      {children}
    </span>
  );
}

export function Spinner({ className }) {
  return <Loader2 className={cx('size-5 animate-spin text-slate-400', className)} aria-label="Loading" />;
}

export function LoadingBlock({ label = 'Loading…', className }) {
  return (
    <div className={cx('flex items-center justify-center gap-3 py-16 text-sm text-slate-500', className)} role="status">
      <Spinner /> {label}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="mb-3 grid size-11 place-items-center rounded-xl bg-slate-100 text-slate-400"><Icon className="size-5" aria-hidden /></div>
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)} role="alert">
      <div className="mb-3 grid size-11 place-items-center rounded-xl bg-rose-50 text-rose-500"><AlertTriangle className="size-5" aria-hidden /></div>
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
    info: 'border-blue-200 bg-blue-50 text-blue-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900'
  };
  const iconTone = { warning: 'text-amber-500', danger: 'text-rose-500', info: 'text-blue-500', success: 'text-emerald-500' };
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

const STAT_TONES = {
  slate:  { card: 'from-slate-50 border-slate-200/80', icon: 'from-slate-500 to-slate-700 shadow-slate-500/30', bar: 'from-slate-400 to-slate-500' },
  blue:   { card: 'from-blue-50 border-blue-100', icon: 'from-blue-500 to-indigo-600 shadow-blue-500/30', bar: 'from-blue-500 to-indigo-500' },
  green:  { card: 'from-emerald-50 border-emerald-100', icon: 'from-emerald-500 to-teal-600 shadow-emerald-500/30', bar: 'from-emerald-500 to-teal-500' },
  red:    { card: 'from-rose-50 border-rose-100', icon: 'from-rose-500 to-pink-600 shadow-rose-500/30', bar: 'from-rose-500 to-pink-500' },
  amber:  { card: 'from-amber-50 border-amber-100', icon: 'from-amber-400 to-orange-500 shadow-amber-500/30', bar: 'from-amber-400 to-orange-500' },
  violet: { card: 'from-violet-50 border-violet-100', icon: 'from-violet-500 to-fuchsia-600 shadow-violet-500/30', bar: 'from-violet-500 to-fuchsia-500' },
  cyan:   { card: 'from-cyan-50 border-cyan-100', icon: 'from-cyan-500 to-sky-600 shadow-cyan-500/30', bar: 'from-cyan-500 to-sky-500' },
  indigo: { card: 'from-indigo-50 border-indigo-100', icon: 'from-indigo-500 to-violet-600 shadow-indigo-500/30', bar: 'from-indigo-500 to-violet-500' }
};

export function StatCard({ label, value, hint, icon: Icon, tone = 'slate', loading }) {
  const t = STAT_TONES[tone] || STAT_TONES.slate;
  return (
    <div className={cx('relative overflow-hidden rounded-xl border bg-gradient-to-br to-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,.04)] transition-shadow hover:shadow-md', t.card)}>
      <span className={cx('absolute inset-x-0 top-0 h-1 bg-gradient-to-r', t.bar)} aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <p className="pt-0.5 text-xs font-medium text-slate-600">{label}</p>
        {Icon && <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white shadow-md', t.icon)}><Icon className="size-4" aria-hidden /></span>}
      </div>
      {loading ? <div className="mt-2 h-7 w-20 animate-pulse rounded bg-white/70" /> : <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>}
      {hint && <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const AVATAR_COLORS = [
  'from-indigo-500 to-violet-500', 'from-emerald-500 to-teal-500', 'from-rose-500 to-pink-500', 'from-amber-400 to-orange-500',
  'from-sky-500 to-cyan-500', 'from-fuchsia-500 to-purple-500', 'from-lime-500 to-green-600', 'from-blue-500 to-indigo-600'
];
const colorFor = (name = '') => AVATAR_COLORS[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % AVATAR_COLORS.length];

export function Avatar({ name, className }) {
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return <span className={cx('grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br text-xs font-semibold text-white shadow-sm', colorFor(name), className)} aria-hidden>{initials}</span>;
}
