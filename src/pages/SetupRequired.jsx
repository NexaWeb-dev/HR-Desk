import { Database } from 'lucide-react';

/** Shown when the Supabase environment variables are missing. */
export default function SetupRequired() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-4 grid size-12 place-items-center rounded-xl bg-blue-50 text-blue-600"><Database className="size-6" /></div>
        <h1 className="text-lg font-semibold text-slate-900">Connect HR Desk to Supabase</h1>
        <p className="mt-2 text-sm text-slate-600">The app can't find its database settings. Add these two variables and restart (or redeploy):</p>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">VITE_SUPABASE_URL=https://xxxx.supabase.co{'\n'}VITE_SUPABASE_ANON_KEY=your-public-anon-key</pre>
        <p className="mt-4 text-xs text-slate-500">Locally they go in <code>.env.local</code>; on Netlify under Site configuration → Environment variables. See the README for the full setup.</p>
      </div>
    </div>
  );
}
