import { lazy, Suspense } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import { isConfigured } from './lib/supabase.js';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { SettingsProvider } from './contexts/SettingsContext.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { RedirectIfSignedIn, RequireHR } from './components/layout/RouteGuards.jsx';
import { LoadingBlock } from './components/common/ui.jsx';
import SetupRequired from './pages/SetupRequired.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Employees = lazy(() => import('./pages/Employees.jsx'));
const EmployeeProfile = lazy(() => import('./pages/EmployeeProfile.jsx'));
const Attendance = lazy(() => import('./pages/Attendance.jsx'));
const AttendanceHistory = lazy(() => import('./pages/AttendanceHistory.jsx'));
const Payroll = lazy(() => import('./pages/Payroll.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

const page = (Component) => <Suspense fallback={<LoadingBlock />}><Component /></Suspense>;

const router = createBrowserRouter([
  { path: '/login', element: <RedirectIfSignedIn><Login /></RedirectIfSignedIn> },
  {
    element: <RequireHR />,
    children: [{
      element: <AppLayout />,
      children: [
        { index: true, element: page(Dashboard) },
        { path: 'employees', element: page(Employees) },
        { path: 'employees/:id', element: page(EmployeeProfile) },
        { path: 'attendance', element: page(Attendance) },
        { path: 'attendance/history', element: page(AttendanceHistory) },
        { path: 'payroll', element: page(Payroll) },
        { path: 'reports', element: page(Reports) },
        { path: 'settings', element: page(Settings) },
        { path: '*', element: <NotFound /> }
      ]
    }]
  }
]);

export default function App() {
  if (!isConfigured) return <SetupRequired />;
  return (
    <AuthProvider>
      <SettingsProvider>
        <RouterProvider router={router} />
        <Toaster position="top-right" richColors closeButton toastOptions={{ duration: 4000 }} />
      </SettingsProvider>
    </AuthProvider>
  );
}
