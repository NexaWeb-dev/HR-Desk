import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronDown, LogOut, Menu, Settings } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSettings } from '../../contexts/SettingsContext.jsx';
import { formatDate, todayISO } from '../../utils/dateHelpers.js';
import { Avatar } from '../common/ui.jsx';

export function Topbar({ onOpenMenu }) {
  const { user, profile, signOut } = useAuth();
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const name = profile?.full_name || user?.email?.split('@')[0] || 'HR';
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <button type="button" className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden" onClick={onOpenMenu} aria-label="Open menu">
        <Menu className="size-5" />
      </button>
      <p className="hidden items-center gap-2 text-[13px] text-slate-500 sm:flex"><CalendarDays className="size-4 text-slate-400" aria-hidden />{formatDate(todayISO(settings.timezone), 'EEEE, d MMMM yyyy')}</p>
      <div className="ml-auto" ref={ref}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
          className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 text-left transition-colors hover:bg-slate-100">
          <Avatar name={name} />
          <span className="hidden min-w-0 sm:block">
            <span className="block max-w-[180px] truncate text-sm font-medium text-slate-800">{name}</span>
            <span className="block max-w-[180px] truncate text-[11px] text-slate-500">HR Manager</span>
          </span>
          <ChevronDown className="size-4 text-slate-400" />
        </button>
        {open && (
          <div role="menu" className="absolute right-4 mt-1.5 w-60 rounded-lg border border-slate-200 bg-white p-1 shadow-[0_8px_24px_rgba(12,52,44,.10)] animate-pop sm:right-6 lg:right-8">
            <p className="truncate border-b border-slate-100 px-2.5 pb-2 pt-1.5 text-xs text-slate-500">{user?.email}</p>
            <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-100"><Settings className="size-4 text-slate-400" /> Settings</Link>
            <button role="menuitem" type="button" onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-rose-700 hover:bg-rose-50"><LogOut className="size-4" /> Sign out</button>
          </div>
        )}
      </div>
    </header>
  );
}
