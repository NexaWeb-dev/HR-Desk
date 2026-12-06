import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Building2, CalendarHeart, History, ImageUp, KeyRound, LogOut, Plus, Save, Trash2, UserCog } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useSettings } from '../contexts/SettingsContext.jsx';
import { auditService, holidayService } from '../services/settingsService.js';
import { useAsync } from '../hooks/useAsync.js';
import { ATTENDANCE_STATUSES, WEEKDAYS } from '../lib/constants.js';
import { formatDate, formatDateTime, todayISO } from '../utils/dateHelpers.js';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, LoadingBlock, PageHeader, cx } from '../components/common/ui.jsx';
import { Field, Input, Select } from '../components/common/form.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';

const TABS = [['company', 'Company', Building2], ['holidays', 'Holidays', CalendarHeart], ['account', 'Account', UserCog], ['audit', 'Audit log', History]];

export default function Settings() {
  const [tab, setTab] = useState('company');
  return (
    <div>
      <PageHeader title="Settings" description="Company preferences, holidays, your account and the audit trail." />
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {TABS.map(([k, label, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cx('-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium', tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>
            <Icon className="size-4" />{label}
          </button>
        ))}
      </div>
      {tab === 'company' && <CompanySettings />}
      {tab === 'holidays' && <Holidays />}
      {tab === 'account' && <Account />}
      {tab === 'audit' && <AuditLog />}
    </div>
  );
}

function CompanySettings() {
  const { settings, update } = useSettings();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  useEffect(() => setForm(settings), [settings]);

  const toggle = (key, value) => setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));

  const onLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) { toast.error('Use a PNG, JPG, SVG or WebP image.'); return; }
    if (file.size > 280 * 1024) { toast.error('The logo must be smaller than 280 KB.'); return; }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, logo_data_url: reader.result }));
    reader.readAsDataURL(file);
  };

  const save = async () => {
    const errs = {};
    if (!form.company_name?.trim()) errs.company_name = 'Company name is required.';
    const wd = Number(form.default_working_days);
    if (!Number.isInteger(wd) || wd < 1 || wd > 31) errs.default_working_days = 'Enter a number from 1 to 31.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await update({
        company_name: form.company_name.trim(), logo_data_url: form.logo_data_url || null,
        default_working_days: wd, weekly_off_days: [...form.weekly_off_days].sort(),
        attendance_statuses: ATTENDANCE_STATUSES.map((s) => s.value).filter((v) => form.attendance_statuses.includes(v)),
        leave_pay_default: form.leave_pay_default
      });
      toast.success('Settings saved');
    } catch (e) { toast.error('Settings were not saved', { description: e.message }); }
    finally { setSaving(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title="Company" description="Shown in the sidebar and on every report." />
        <div className="space-y-4 p-5">
          <Field label="Company name" required error={errors.company_name}>
            {({ id, invalid }) => <Input id={id} invalid={invalid} value={form.company_name} maxLength={120} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />}
          </Field>
          <Field label="Company logo" hint="PNG, JPG, SVG or WebP, up to 280 KB.">
            {() => (
              <div className="flex items-center gap-3">
                <div className="grid size-14 place-items-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50">
                  {form.logo_data_url ? <img src={form.logo_data_url} alt="Company logo" className="size-full object-contain" /> : <ImageUp className="size-5 text-slate-400" />}
                </div>
                <label className="inline-flex h-9 cursor-pointer items-center rounded-md bg-white px-3.5 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:ring-slate-300 focus-within:ring-2 focus-within:ring-brand-600">
                  Upload<input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="sr-only" onChange={onLogo} />
                </label>
                {form.logo_data_url && <Button variant="ghost" size="sm" onClick={() => setForm({ ...form, logo_data_url: null })}>Remove</Button>}
              </div>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Currency">{({ id }) => <Input id={id} value="INR (₹)" disabled />}</Field>
            <Field label="Time zone">{({ id }) => <Input id={id} value={form.timezone} disabled />}</Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Payroll" description="How monthly salaries are calculated." />
        <div className="space-y-4 p-5">
          <Field label="Payroll calculation method" hint="Daily salary = monthly salary ÷ 30, whatever the length of the month.">
            {({ id }) => <Select id={id} value={form.payroll_method} disabled><option value="fixed_30">Fixed 30 days</option></Select>}
          </Field>
          <Field label="Default working days per month" error={errors.default_working_days} hint="For reference in reports. It does not change the 30-day salary calculation.">
            {({ id, invalid }) => <Input id={id} type="number" min={1} max={31} invalid={invalid} value={form.default_working_days} onChange={(e) => setForm({ ...form, default_working_days: e.target.value })} className="w-28" />}
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-slate-700">How leave affects pay (default for new leave)</legend>
            <div className="space-y-2">
              {[['pending', 'Pending policy (recommended)', 'Leave is not deducted, and payroll asks HR to decide each leave day before finalizing.'],
                ['paid', 'Paid', 'Leave days are paid automatically.'],
                ['unpaid', 'Unpaid', 'Leave days are deducted like absences.']].map(([v, label, hint]) => (
                <label key={v} className={cx('flex cursor-pointer gap-3 rounded-lg border p-3', form.leave_pay_default === v ? 'border-brand-500 bg-brand-50/40' : 'border-slate-200 hover:bg-slate-50')}>
                  <input type="radio" name="leave_pay_default" className="mt-0.5" checked={form.leave_pay_default === v} onChange={() => setForm({ ...form, leave_pay_default: v })} />
                  <span><span className="block text-sm font-medium text-slate-800">{label}</span><span className="block text-xs text-slate-500">{hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Card>

      <Card>
        <CardHeader title="Weekly off days" description="These days are marked Weekly Off automatically for everyone (a paid day, no salary cut). HR marks all other days. Anyone who worked can still be changed to Present." />
        <div className="flex flex-wrap gap-2 p-5">
          {WEEKDAYS.map((d, i) => (
            <label key={d} className={cx('inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', form.weekly_off_days.includes(i) ? 'border-brand-500 bg-brand-50/50 text-brand-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}>
              <input type="checkbox" checked={form.weekly_off_days.includes(i)} onChange={() => toggle('weekly_off_days', i)} />{d}
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Attendance options" description="Statuses offered when marking attendance. Present and Absent are always available." />
        <div className="flex flex-wrap gap-2 p-5">
          {ATTENDANCE_STATUSES.map((s) => {
            const locked = s.value === 'present' || s.value === 'absent';
            return (
              <label key={s.value} className={cx('inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm', locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-slate-50', 'border-slate-200 text-slate-700')}>
                <input type="checkbox" disabled={locked} checked={form.attendance_statuses.includes(s.value)} onChange={() => toggle('attendance_statuses', s.value)} />
                <span className={cx('size-2 rounded-full', s.dot)} />{s.label}
              </label>
            );
          })}
        </div>
      </Card>

      <div className="lg:col-span-2"><Button icon={Save} loading={saving} onClick={save}>Save settings</Button></div>
    </div>
  );
}

function Holidays() {
  const { data, loading, error, reload } = useAsync(() => holidayService.list(), []);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const year = Number(todayISO().slice(0, 4));
  const [showYear, setShowYear] = useState(year);
  const years = useMemo(() => [...new Set([year, year + 1, ...(data || []).map((h) => Number(h.holiday_date.slice(0, 4)))])].sort((a, b) => b - a), [data, year]);
  const list = (data || []).filter((h) => h.holiday_date.startsWith(String(showYear)));

  const add = async (e) => {
    e.preventDefault();
    if (!date || !name.trim()) { toast.error('Enter a date and a name.'); return; }
    setBusy(true);
    try { await holidayService.add(date, name); toast.success('Holiday added'); setDate(''); setName(''); reload(); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try { await holidayService.remove(removing.id); toast.success('Holiday removed'); setRemoving(null); reload(); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <Card>
      <CardHeader title="Company holidays" description="On these dates the attendance page offers to mark everyone as Holiday."
        actions={<Select aria-label="Year" value={showYear} onChange={(e) => setShowYear(Number(e.target.value))} className="w-auto">{years.map((y) => <option key={y}>{y}</option>)}</Select>} />
      <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-5">
        <Field label="Date">{({ id }) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />}</Field>
        <Field label="Name" className="min-w-56 flex-1">{({ id }) => <Input id={id} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Diwali" />}</Field>
        <Button type="submit" icon={Plus} loading={busy && !removing}>Add holiday</Button>
      </form>
      {loading && !data ? <LoadingBlock /> : error ? <ErrorState message={error} onRetry={reload} />
        : list.length === 0 ? <EmptyState icon={CalendarHeart} title={`No holidays in ${showYear}`} />
        : (
          <ul className="divide-y divide-slate-100">
            {list.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className="w-36 text-slate-500">{formatDate(h.holiday_date, 'EEE, d MMM yyyy')}</span>
                <span className="flex-1 font-medium text-slate-800">{h.name}</span>
                <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setRemoving(h)} aria-label={`Remove ${h.name}`}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
      <ConfirmDialog open={Boolean(removing)} onClose={() => setRemoving(null)} tone="danger" loading={busy} onConfirm={remove}
        title="Remove holiday?" confirmLabel="Remove" message={removing && `${removing.name} on ${formatDate(removing.holiday_date)} will be removed. Attendance already marked as Holiday is not changed.`} />
    </Card>
  );
}

function Account() {
  const { user, signOut, changePassword } = useAuth();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.current) errs.current = 'Enter your current password.';
    if (f.next.length < 10) errs.next = 'Use at least 10 characters.';
    else if (!/[A-Za-z]/.test(f.next) || !/\d/.test(f.next)) errs.next = 'Use letters and numbers.';
    if (f.next !== f.confirm) errs.confirm = 'The passwords do not match.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try { await changePassword(f.current, f.next); toast.success('Password changed'); setF({ current: '', next: '', confirm: '' }); }
    catch (err) { if (/password/i.test(err.message)) setErrors({ current: err.message }); else toast.error(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title="HR account" />
        <div className="space-y-4 p-5">
          <Field label="Email">{({ id }) => <Input id={id} value={user?.email || ''} disabled />}</Field>
          <p className="text-xs text-slate-500">To change the sign-in email, update the user in the Supabase dashboard (Authentication → Users).</p>
          <Button variant="secondary" icon={LogOut} onClick={signOut}>Sign out</Button>
        </div>
      </Card>
      <Card>
        <CardHeader title="Change password" />
        <form className="space-y-4 p-5" onSubmit={submit} noValidate>
          <Field label="Current password" error={errors.current}>{({ id, invalid }) => <Input id={id} type="password" autoComplete="current-password" invalid={invalid} value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />}</Field>
          <Field label="New password" error={errors.next} hint="At least 10 characters with letters and numbers.">{({ id, invalid }) => <Input id={id} type="password" autoComplete="new-password" invalid={invalid} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />}</Field>
          <Field label="Confirm new password" error={errors.confirm}>{({ id, invalid }) => <Input id={id} type="password" autoComplete="new-password" invalid={invalid} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />}</Field>
          <Button type="submit" icon={KeyRound} loading={busy}>Change password</Button>
        </form>
      </Card>
    </div>
  );
}

const ACTION_LABEL = { create: 'Created', update: 'Updated', delete: 'Deleted', payroll_finalize: 'Finalized payroll', payroll_reopen: 'Reopened payroll', payroll_adjustment: 'Payroll adjustment' };
const ENTITY_LABEL = { employees: 'Employee', attendance: 'Attendance', payroll: 'Payroll', holidays: 'Holiday', company_settings: 'Settings' };

function AuditLog() {
  const [entity, setEntity] = useState('');
  const { data, loading, error, reload } = useAsync(() => auditService.recent({ limit: 200, entity: entity || null }), [entity]);
  return (
    <Card>
      <CardHeader title="Audit log" description="The latest 200 changes. Entries cannot be edited or deleted."
        actions={<Select aria-label="Filter" value={entity} onChange={(e) => setEntity(e.target.value)} className="w-auto">
          <option value="">Everything</option>{Object.entries(ENTITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>} />
      {loading && !data ? <LoadingBlock /> : error ? <ErrorState message={error} onRetry={reload} />
        : !data.length ? <EmptyState icon={History} title="No activity yet" />
        : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                <th className="px-5 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">Action</th><th className="px-3 py-2.5 font-medium">Details</th><th className="px-5 py-2.5 font-medium">By</th>
              </tr></thead>
              <tbody>{data.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 align-top last:border-0">
                  <td className="whitespace-nowrap px-5 py-2.5 text-xs text-slate-500">{formatDateTime(a.created_at)}</td>
                  <td className="px-3 py-2.5"><Badge className="bg-slate-50 text-slate-700 ring-slate-500/20">{ACTION_LABEL[a.action] || a.action}</Badge> <span className="text-xs text-slate-500">{ENTITY_LABEL[a.entity] || a.entity}</span></td>
                  <td className="max-w-md px-3 py-2.5 text-xs text-slate-600">{describe(a)}</td>
                  <td className="px-5 py-2.5 text-xs text-slate-500">{a.actor_email || 'System'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      <div className="border-t border-slate-100 px-5 py-3"><Alert tone="info">Attendance edits record the old and new status. Reopened payroll keeps the full previous snapshot here.</Alert></div>
    </Card>
  );
}

function describe(a) {
  const d = a.details || {};
  if (a.action === 'payroll_finalize') return `${d.month}/${d.year} · net ₹${Number(d.net_salary).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  if (a.action === 'payroll_reopen') return `Reason: “${d.reason}”`;
  if (a.action === 'payroll_adjustment') return `${d.month}/${d.year} · allowances ₹${d.allowances}, deductions ₹${d.other_deductions}${d.reason ? ` · ${d.reason}` : ''}`;
  if (a.entity === 'attendance' && a.action === 'create') return `${d.attendance_date}: ${d.status}`;
  if (a.entity === 'employees' && a.action === 'create') return `${d.employee_code} ${d.full_name}`;
  if (a.entity === 'holidays') return `${d.holiday_date} ${d.name}`;
  if (a.action === 'update') {
    const parts = Object.entries(d).filter(([, v]) => v && typeof v === 'object' && 'from' in v)
      .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${fmt(v.from)} → ${fmt(v.to)}`);
    const ctx = d.attendance_date ? `${d.attendance_date} · ` : '';
    return ctx + (parts.join('; ') || 'changed');
  }
  return '';
}
const fmt = (v) => (v === null || v === undefined || v === '' ? '—' : Array.isArray(v) ? v.join(', ') : String(v));
