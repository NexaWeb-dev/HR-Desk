import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { settingsService } from '../services/settingsService.js';
import { useAuth } from './AuthContext.jsx';
import { ATTENDANCE_STATUSES } from '../lib/constants.js';

const SettingsContext = createContext(null);

const FALLBACK = {
  company_name: 'HR Desk', logo_data_url: null, currency: 'INR', timezone: 'Asia/Kolkata', payroll_method: 'fixed_30',
  payroll_divisor: 30, default_working_days: 26, weekly_off_days: [0],
  attendance_statuses: ATTENDANCE_STATUSES.map((s) => s.value), leave_pay_default: 'pending'
};

export function SettingsProvider({ children }) {
  const { isHR } = useAuth();
  const [settings, setSettings] = useState(FALLBACK);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const s = await settingsService.get();
      setSettings({ ...FALLBACK, ...s });
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { if (isHR) refresh(); }, [isHR, refresh]);

  const update = useCallback(async (patch) => {
    const s = await settingsService.update(patch);
    setSettings({ ...FALLBACK, ...s });
    return s;
  }, []);

  const value = useMemo(() => ({
    settings,
    loaded,
    error,
    refresh,
    update,
    divisor: Number(settings.payroll_divisor) || 30,
    enabledStatuses: ATTENDANCE_STATUSES.filter((s) => settings.attendance_statuses.includes(s.value))
  }), [settings, loaded, error, refresh, update]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
