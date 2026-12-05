import { NavLink } from 'react-router-dom';
import { BarChart3, CalendarCheck2, CalendarRange, ChevronsLeft, ChevronsRight, FileSpreadsheet, LayoutDashboard, Settings, Users, Wallet, X } from 'lucide-react';
import { cx } from '../common/ui.jsx';
import { useSettings } from '../../contexts/SettingsContext.jsx';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck2, end: true },
  { to: '/attendance/history', label: 'Attendance History', icon: CalendarRange },
  { to: '/payroll', label: 'Payroll', icon: Wallet },
  { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
  { to: '/settings', label: 'Settings', icon: Settings }
];

function Brand({ collapsed }) {
  const { settings } = useSettings();
  return (
    <div className={cx('flex h-16 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
      {settings.logo_data_url
        ? <img src={settings.logo_data_url} alt="" className="size-8 rounded-lg object-contain" />
        : <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-900/40"><BarChart3 className="size-4" /></span>}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-white">HR Desk</p>
          <p className="truncate text-[11px] text-indigo-200/80">{settings.company_name}</p>
        </div>
      )}
    </div>
  );
}

function NavItems({ collapsed, onNavigate }) {
  return (
    <nav className="flex-1 space-y-1 px-2.5 py-3" aria-label="Main">
      {!collapsed && <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[.14em] text-indigo-300/50">Menu</p>}
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
          className={({ isActive }) => cx(
            'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all',
            collapsed && 'justify-center px-0',
            isActive
              ? 'bg-gradient-to-r from-white/15 to-white/5 text-white shadow-inner ring-1 ring-white/10'
              : 'text-indigo-100/70 hover:bg-white/5 hover:text-white'
          )}>
          {({ isActive }) => (<>
            {isActive && <span className="absolute -left-2.5 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-cyan-300 to-fuchsia-400" aria-hidden />}
            <Icon className={cx('size-[18px] shrink-0', isActive ? 'text-cyan-300' : 'text-indigo-200/60 group-hover:text-indigo-100')} aria-hidden />
            {!collapsed && <span className="truncate">{label}</span>}
          </>)}
        </NavLink>
      ))}
    </nav>
  );
}

export function Sidebar({ collapsed, onToggle }) {
  return (
    <aside className={cx('sticky top-0 hidden h-screen shrink-0 flex-col bg-gradient-to-b from-[#1e1b4b] via-[#251f63] to-[#2e1065] transition-[width] duration-200 lg:flex', collapsed ? 'w-[72px]' : 'w-60')}>
      <Brand collapsed={collapsed} />
      <NavItems collapsed={collapsed} />
      <div className="border-t border-white/10 p-2.5">
        <button type="button" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cx('flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-indigo-200/70 hover:bg-white/5 hover:text-white', collapsed && 'justify-center px-0')}>
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      </div>
    </aside>
  );
}

export function MobileSidebar({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-slate-900/30 animate-fade-in" onClick={onClose} aria-hidden />
      <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-gradient-to-b from-[#1e1b4b] via-[#251f63] to-[#2e1065] shadow-xl animate-fade-in" aria-label="Navigation">
        <div className="flex items-center justify-between pr-2"><Brand /><button type="button" onClick={onClose} aria-label="Close menu" className="grid size-8 place-items-center rounded-lg text-indigo-200 hover:bg-white/10"><X className="size-4" /></button></div>
        <NavItems onNavigate={onClose} />
      </aside>
    </div>
  );
}
