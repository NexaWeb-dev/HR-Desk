import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Button, LoadingBlock } from '../common/ui.jsx';

/** Only a signed-in, approved HR account gets past this point. */
export function RequireHR() {
  const { session, isHR, loading, profile, profileError, signOut, user } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center"><LoadingBlock label="Checking your session…" /></div>;
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isHR) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto mb-4 grid size-11 place-items-center rounded-lg bg-amber-50 text-amber-700"><ShieldAlert className="size-6" /></div>
          <h1 className="text-lg font-semibold text-slate-900">This account doesn't have access</h1>
          <p className="mt-2 text-sm text-slate-500">
            You're signed in as <b className="text-slate-700">{user?.email}</b>, but it isn't approved as the HR account.
            Ask your administrator to grant access as described in the README.
          </p>
          <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {profileError ? `Could not read the profile: ${profileError}`
              : !profile ? 'No profile row exists for this login. Run supabase/seed.sql to create and approve it.'
              : !profile.is_active ? 'This profile has been deactivated.'
              : `Profile role is “${profile.role}”, not hr_admin.`}
          </p>
          <Button variant="secondary" className="mt-6" onClick={signOut}>Sign out</Button>
        </div>
      </div>
    );
  }
  return <Outlet />;
}

export function RedirectIfSignedIn({ children }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (session) return <Navigate to={location.state?.from?.pathname || '/'} replace />;
  return children;
}
