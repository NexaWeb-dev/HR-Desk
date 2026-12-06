import { NavLink } from 'react-router-dom';
import { CalendarCheck2, CalendarRange, ChevronsLeft, ChevronsRight, FileSpreadsheet, LayoutDashboard, LogOut, Settings, Users, Wallet, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { cx } from '../common/ui.jsx';

const initials = (n) => n.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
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

/** Geometric HR mark: two overlapping figures on a lime tile. */
export function LogoMark() {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-lime-accent text-forest-950" aria-hidden>
      <svg viewBox="0 0 20 20" className="size-[18px]" fill="currentColor">
        <circle cx="7" cy="6.5" r="2.6" /><path d="M2.5 16a4.5 4.5 0 0 1 9 0z" />
        <circle cx="13.5" cy="7.5" r="2.2" opacity=".55" /><path d="M10.2 16a3.8 3.8 0 0 1 7.3-1.4V16z" opacity=".55" />
      </svg>
    </span>
  );
}

function Brand({ collapsed }) {
  const { settings } = useSettings();
  return (
    <div className={cx('flex h-14 shrink-0 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
      {settings.logo_data_url
        ? <img src={settings.logo_data_url} alt="" className="size-8 rounded-lg bg-white object-contain p-0.5" />
        : <LogoMark />}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[15px] font-semibold tracking-tight text-white">HR Desk</p>
          <p className="truncate text-[11px] text-forest-400">{settings.company_name}</p>
        </div>
      )}
    </div>
  );
}

function NavItems({ collapsed, onNavigate }) {
  return (
    <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3 py-3" aria-label="Main">
      {!collapsed && <p className="px-2.5 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[.14em] text-forest-400/70">Menu</p>}
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
          className={({ isActive }) => cx(
            'group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13px] font-medium transition-[background-color,color] duration-200',
            collapsed && 'justify-center px-0',
            isActive ? 'bg-forest text-white ring-1 ring-inset ring-white/[.06]' : 'text-white/80 hover:bg-white/[.05] hover:text-white'
          )}>
          {({ isActive }) => (<>
            {isActive && <span className={cx('absolute top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-lime-400', collapsed ? 'left-1' : 'left-1')} aria-hidden />}
            <Icon className={cx('size-4 shrink-0 transition-colors', isActive ? 'text-lime-300' : 'text-forest-400 group-hover:text-forest-300')} strokeWidth={1.9} aria-hidden />
            {!collapsed && <span className="truncate">{label}</span>}
          </>)}
        </NavLink>
      ))}
    </nav>
  );
}

function UserFooter({ collapsed, onToggle }) {
  const { user, profile, signOut } = useAuth();
  const name = profile?.full_name || user?.email?.split('@')[0] || 'HR';
  return (
    <div className="space-y-1 border-t border-white/[.07] p-3">
      <div className={cx('flex items-center gap-2.5 rounded-lg px-1.5 py-1.5', collapsed && 'justify-center px-0')}>
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-800 text-[11px] font-semibold text-sage ring-1 ring-inset ring-white/10" aria-hidden>{initials(name)}</span>
        {!collapsed && (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-white">{name}</p>
            <p className="truncate text-[11px] text-forest-400">HR Manager</p>
          </div>
        )}
        {!collapsed && (
          <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out"
            className="grid size-8 place-items-center rounded-lg text-forest-400 transition-colors hover:bg-white/[.06] hover:text-white"><LogOut className="size-4" /></button>
        )}
      </div>
      {onToggle && (
        <button type="button" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cx('flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium text-forest-400 transition-colors hover:bg-white/[.05] hover:text-white', collapsed && 'justify-center px-0')}>
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      )}
    </div>
  );
}

export function Sidebar({ collapsed, onToggle }) {
  return (
    <aside className={cx('sticky top-0 hidden h-screen shrink-0 flex-col bg-forest-950 transition-[width] duration-300 ease-out lg:flex', collapsed ? 'w-[68px]' : 'w-60')}>
      <Brand collapsed={collapsed} />
      <NavItems collapsed={collapsed} />
      <UserFooter collapsed={collapsed} onToggle={onToggle} />
    </aside>
  );
}

export function MobileSidebar({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-forest-950/50 animate-fade-in" onClick={onClose} aria-hidden />
      <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-forest-950 animate-fade-in" aria-label="Navigation">
        <div className="relative"><Brand /><button type="button" onClick={onClose} aria-label="Close menu" className="absolute right-2 top-3 grid size-8 place-items-center rounded-lg text-forest-400 hover:bg-white/10 hover:text-white"><X className="size-4" /></button></div>
        <NavItems onNavigate={onClose} />
        <UserFooter />
      </aside>
    </div>
  );
}
