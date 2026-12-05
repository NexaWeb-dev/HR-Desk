import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './ui.jsx';

export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
      <span>Showing <b className="font-medium text-slate-700">{from}–{to}</b> of {total}</span>
      <div className="flex items-center gap-1">
        <IconButton icon={ChevronLeft} label="Previous page" onClick={() => onChange(page - 1)} disabled={page <= 1} />
        <span className="px-1 tabular-nums">Page {page} of {pages}</span>
        <IconButton icon={ChevronRight} label="Next page" onClick={() => onChange(page + 1)} disabled={page >= pages} />
      </div>
    </div>
  );
}
