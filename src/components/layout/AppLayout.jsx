import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar, MobileSidebar } from './Sidebar.jsx';
import { Topbar } from './Topbar.jsx';
import { useLocalPreference } from '../../hooks/useLocalPreference.js';
import { useSettings } from '../../contexts/SettingsContext.jsx';
import { Alert } from '../common/ui.jsx';

export function AppLayout() {
  const [collapsed, setCollapsed] = useLocalPreference('hrdesk.sidebarCollapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { error } = useSettings();
  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <MobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {error && <Alert tone="danger" title="Company settings could not be loaded" className="mb-4">{error}</Alert>}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
