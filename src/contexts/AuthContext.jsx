import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { friendlyError } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);

  const loadProfile = useCallback(async (user) => {
    if (!user) { setProfile(null); setProfileError(null); return; }
    const { data, error } = await supabase.from('profiles').select('id, email, full_name, role, is_active').eq('id', user.id).maybeSingle();
    setProfile(error ? null : data);
    setProfileError(error ? friendlyError(error) : null);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user);
      if (active) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'SIGNED_OUT') {
        // Defer the query so it doesn't run inside Supabase's auth callback lock
        setTimeout(() => loadProfile(next?.user), 0);
      }
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const signIn = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Incorrect email or password.' : friendlyError(error));
    await loadProfile(data.user);
    return data;
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  /** Confirm the current user's password (used before sensitive actions). */
  const reauthenticate = useCallback(async (password) => {
    const email = session?.user?.email;
    if (!email) throw new Error('Your session has ended. Please sign in again.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error('That password is not correct.');
  }, [session]);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    await reauthenticate(currentPassword);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(friendlyError(error));
  }, [reauthenticate]);

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    profile,
    profileError,
    isHR: profile?.role === 'hr_admin' && profile?.is_active === true,
    loading,
    signIn,
    signOut,
    reauthenticate,
    changePassword,
    refreshProfile: () => loadProfile(session?.user)
  }), [session, profile, profileError, loading, signIn, signOut, reauthenticate, changePassword, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
