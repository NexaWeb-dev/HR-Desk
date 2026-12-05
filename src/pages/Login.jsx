import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole, BarChart3 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Button, Alert } from '../components/common/ui.jsx';
import { Field, Input } from '../components/common/form.jsx';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setBusy(true);
    try { await signIn(email, password); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-2">
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-brand-600 text-white"><BarChart3 className="size-5" /></span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">HR Desk</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
          <p className="mt-1.5 text-sm text-slate-500">Attendance and payroll for your team. Authorised HR staff only.</p>

          <form className="mt-8 space-y-4" onSubmit={submit} noValidate>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Work email">
              {({ id }) => <Input id={id} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hr@company.com" autoFocus />}
            </Field>
            <Field label="Password">
              {({ id }) => (
                <div className="relative">
                  <Input id={id} type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-slate-400 hover:text-slate-700">
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              )}
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={busy} icon={LockKeyhole}>Sign in</Button>
          </form>
          <p className="mt-6 text-xs text-slate-400">There is no public sign-up. Accounts are created by your administrator.</p>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-slate-900 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(60%_60%_at_70%_30%,rgba(37,99,235,.45),transparent_70%)]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <div className="mb-10 grid max-w-md grid-cols-7 gap-1.5" aria-hidden>
            {Array.from({ length: 35 }, (_, i) => {
              const c = [5, 6, 12, 13, 19, 20, 26, 27, 33, 34].includes(i) ? 'bg-white/10' : i === 16 ? 'bg-rose-400/80' : i === 23 ? 'bg-blue-400/80' : i === 9 ? 'bg-orange-400/80' : 'bg-emerald-400/70';
              return <span key={i} className={`aspect-square rounded-md ${c}`} />;
            })}
          </div>
          <p className="text-2xl font-semibold leading-snug tracking-tight">No more registers.<br />No more salary spreadsheets.</p>
          <p className="mt-3 max-w-md text-sm text-slate-300">Mark daily attendance in seconds, review payroll with every deduction explained, and download Excel reports for any month.</p>
        </div>
      </div>
    </div>
  );
}
