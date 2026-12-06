import { forwardRef, useId } from 'react';
import { Search, X } from 'lucide-react';
import { cx } from './ui.jsx';

/** Full width unless the caller sets its own width (w-…). */
const width = (className) => (/(^|\s)w-/.test(className || '') ? '' : 'w-full');
const base = 'block rounded-lg border-0 bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 transition-shadow placeholder:text-slate-400 hover:ring-slate-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-brand-600 disabled:bg-slate-50 disabled:text-slate-500 disabled:hover:ring-slate-300';

export function Field({ label, hint, error, required, children, className }) {
  const id = useId();
  const child = typeof children === 'function' ? children({ id, invalid: Boolean(error), describedBy: error ? `${id}-err` : hint ? `${id}-hint` : undefined }) : children;
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-slate-700">{label}{required && <span className="text-rose-500"> *</span>}</label>}
      {child}
      {error ? <p id={`${id}-err`} className="mt-1 text-xs text-rose-600">{error}</p> : hint ? <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ className, invalid, ...props }, ref) {
  return <input ref={ref} className={cx(base, width(className), 'h-9', invalid && 'ring-rose-400 focus:ring-rose-500', className)} aria-invalid={invalid || undefined} {...props} />;
});

export const Select = forwardRef(function Select({ className, invalid, children, ...props }, ref) {
  return <select ref={ref} className={cx(base, width(className), 'h-9 pr-8', invalid && 'ring-rose-400', className)} aria-invalid={invalid || undefined} {...props}>{children}</select>;
});

export const Textarea = forwardRef(function Textarea({ className, invalid, ...props }, ref) {
  return <textarea ref={ref} className={cx(base, width(className), 'py-2', invalid && 'ring-rose-400', className)} aria-invalid={invalid || undefined} {...props} />;
});

export function SearchInput({ value, onChange, placeholder = 'Search…', className, ...props }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className={cx(base, 'w-full h-9 pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden')} {...props} />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search"
          className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-slate-400 hover:text-slate-700">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
