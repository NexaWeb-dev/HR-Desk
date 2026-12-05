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
    <div className={cx('flex h-14 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
      {settings.logo_data_url
        ? <img src={settings.logo_data_url} alt="" className="size-8 rounded-lg object-contain" />
        : <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-600 text-white"><BarChart3 className="size-4" /></span>}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-slate-900">HR Desk</p>
          <p className="truncate text-[11px] text-slate-500">{settings.company_name}</p>
        </div>
      )}
    </div>
  );
}

function NavItems({ collapsed, onNavigate }) {
  return (
    <nav className="flex-1 space-y-0.5 px-2.5 py-3" aria-label="Main">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
          className={({ isActive }) => cx(
            'group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors',
            collapsed && 'justify-center px-0',
            isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          )}>
          {({ isActive }) => (<>
            <Icon className={cx('size-[18px] shrink-0', isActive ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600')} aria-hidden />
            {!collapsed && <span className="truncate">{label}</span>}
          </>)}
        </NavLink>
      ))}
    </nav>
  );
}

export function Sidebar({ collapsed, onToggle }) {
  return (
    <aside className={cx('sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex', collapsed ? 'w-[68px]' : 'w-60')}>
      <Brand collapsed={collapsed} />
      <NavItems collapsed={collapsed} />
      <div className="border-t border-slate-100 p-2.5">
        <button type="button" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cx('flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800', collapsed && 'justify-center px-0')}>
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
      <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-white shadow-xl animate-fade-in" aria-label="Navigation">
        <div className="flex items-center justify-between pr-2"><Brand /><button type="button" onClick={onClose} aria-label="Close menu" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="size-4" /></button></div>
        <NavItems onNavigate={onClose} />
      </aside>
    </div>
  );
}
