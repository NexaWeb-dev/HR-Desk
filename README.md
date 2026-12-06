# HR Desk

Attendance and payroll for a small company (about 40–70 employees), run by one HR manager.

- **Daily attendance** for everyone in about a minute: one-click statuses, keyboard shortcuts, “mark all present”, and a single save per day.
- **Payroll calculated automatically** with the fixed 30-day method. Every deduction is shown, nothing is guessed, and finalized months are locked as snapshots.
- **Excel reports** for any month: attendance, payroll, or a complete workbook.

Built with React + Vite + Tailwind CSS on Supabase (PostgreSQL, Auth, Row Level Security). There is no separate backend server.

---

## 1. Install

Requirements: Node.js 20 or newer.

```bash
npm install
```

## 2. Create and configure Supabase

1. Create a project at [supabase.com](https://supabase.com) (choose the Mumbai region for Indian users).
2. **Turn off public sign-ups:** Authentication → Sign In / Providers → Email → switch off **Allow new users to sign up**. HR Desk has no registration page, and this also blocks sign-ups made directly against the API.
3. **Run the database migrations, in order:** open SQL Editor → New query, paste the whole of `supabase/migrations/20261205000001_init.sql` and click **Run**, then do the same with `20261205000002_explicit_grants.sql` and `20261206000001_auto_weekly_off.sql`. The second file is required on newer Supabase projects, which no longer give signed-in users access to new tables automatically. The third marks weekly off days (Sunday by default) automatically.
   With the Supabase CLI you can run `supabase link --project-ref <ref>` and then `supabase db push` instead.

The migration creates the tables (`profiles`, `employees`, `attendance`, `holidays`, `payroll`, `company_settings`, `audit_logs`), constraints, indexes, Row Level Security policies, audit triggers and the database functions the app uses.

## 3. Create the HR account

1. Supabase → Authentication → Users → **Add user** → **Create new user**. Enter the HR email and a strong password, and tick **Auto Confirm User**.
2. SQL Editor: open `supabase/seed.sql`, change the company name and the HR email, and run it. This promotes that user to `hr_admin`.

New users start with no access (`role = 'pending'`). Only a profile with `role = 'hr_admin'` can read or change any company data. This is enforced inside the database, not just hidden in the app. To revoke access, set `is_active = false` on the profile.

## 4. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from Supabase → Project Settings → API:

```
VITE_SUPABASE_URL=https://<your-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon / publishable key>
```

Use **only** the public anon (publishable) key. Never put the `service_role` key in the frontend or in Netlify environment variables for this site.

## 5. Run locally

```bash
npm run dev        # http://localhost:5173
```

## 6. Build for production

```bash
npm run build      # output in dist/
npm run preview    # serve the production build locally
```

## 7. Deploy on Netlify

1. Push this folder to a Git repository and choose **Add new site → Import an existing project** in Netlify. Alternatively, drag the `dist/` folder into Netlify Drop after building locally with your `.env.local` in place.
2. Build settings come from `netlify.toml` (`npm run build`, publish `dist`).
3. Site configuration → Environment variables: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then trigger a new deploy.
4. Single-page routes (for example `/payroll`) work on refresh thanks to the redirect in `netlify.toml` and `public/_redirects`.
5. Optional: in Supabase → Authentication → URL Configuration, set the Site URL to your Netlify address.

---

## How payroll is calculated

The fixed 30-day method, version 1:

| Item | Rule |
|---|---|
| Daily salary | Monthly salary ÷ 30 |
| Full month employed | Payable base = full monthly salary (any month length) |
| Joined or left mid-month | Payable base = daily salary × days employed in the month (capped at 30) |
| Present, Weekly Off, Holiday | No deduction |
| Absent | Deduct 1 × daily salary |
| Half Day | Deduct ½ × daily salary |
| Leave | **Not deducted.** Marked “pay pending” until HR decides *paid* or *unpaid* for each leave day. Unpaid leave is deducted like an absence. |
| Allowances / other deductions | Entered by HR with a required reason |
| Net salary | Payable base − absent/unpaid deduction − half-day deduction + allowances − other deductions |

Each amount is rounded to 2 decimals (half away from zero). Example: ₹10,000 with 2 absent days → deduction ₹666.67 → net **₹9,333.33**.

**Finalizing is blocked until a salary is complete:** every day of the employment period must have attendance, every leave day must have a pay decision, and the net salary cannot be negative. Missing attendance is never assumed to be present or absent.

**Finalized payroll is a snapshot.** It stores the figures and that month's attendance. Later attendance edits do not change it; the app flags the difference. Reopening needs a written reason and the HR password, and the previous snapshot is kept in the audit log.

The calculation lives in two places that must agree: `public.calculate_payroll()` in the database, which is authoritative and is what finalizing stores, and `src/utils/salaryCalculator.js`, which powers the instant preview. The tests check both against the same cases.

Statutory deductions (PF, ESI, TDS, professional tax) are not part of version 1.

### Leave policy (future)

Each attendance row has `leave_pay_status` (`pending` / `paid` / `unpaid`) and a reserved `leave_type` (`casual`, `sick`, `earned`, …). Settings → Payroll lets you change the default for new leave once the policy is confirmed. There is no leave request or approval workflow yet, by design.

---

## Using HR Desk

- **Attendance:** pick a date (today by default). Click a status, or click a row and press **P** Present, **A** Absent, **L** Leave, **H** Half day, **W** Weekly off, **O** Holiday; **↑/↓** moves between rows and **Ctrl+S** saves. Unmarked employees stay highlighted. Weekly off days (Sunday by default, set in Settings) are marked **Weekly Off** automatically for everyone who has nothing marked, up to today, so Sundays never cut salary; HR only marks the other days. Anyone who worked on a Sunday can be changed to Present. Months with finalized payroll are not touched. On company holidays the page offers to mark the remaining employees in one click.
- **Payroll:** choose the month, review the table, and click a row for the full breakdown. Resolve pending leave and missing days there, add allowances or deductions, then **Finalize**.
- **Reports:** choose any month and download the attendance, payroll or complete workbook. Payroll files are labelled **FINAL** only when every salary in the month is finalized. Otherwise they say **PREVIEW, NOT FINAL** in the file name, the title and on each preview row.
- **Leavers:** deactivate the employee with their last working day. History is kept, and employees with records can't be deleted.

---

## Tests

```bash
npm test           # payroll calculator + Excel report tests (Vitest)
npm run test:db    # database tests: needs PostgreSQL 15+ (initdb, pg_ctl, psql on PATH)
```

`test:db` starts a temporary PostgreSQL instance in a temp folder, loads a stand-in for Supabase's auth schema and roles, applies the migration, runs `supabase/tests/10_payroll_tests.sql`, and deletes everything afterwards. It covers the required scenarios: Rohit ₹9,333.33, Sahil ₹14,750.00, Priya's pending leave, duplicate attendance, finalized payroll staying unchanged, and RLS blocking anonymous and unapproved users. It also covers mid-month joiners and leavers, missing days, adjustments, reopening, audit logging and rounding parity with the JavaScript calculator.

## Project structure

```
src/
  components/  layout · common · dashboard · employees · attendance · payroll
  contexts/    AuthContext (session, profile, re-authentication) · SettingsContext
  hooks/       useAsync · useUnsavedChanges · useLocalPreference (UI preferences only)
  lib/         supabase client · API helpers (error messages, paging past 1,000 rows) · constants
  pages/       Login · Dashboard · Employees · EmployeeProfile · Attendance · AttendanceHistory · Payroll · Reports · Settings
  services/    employee · attendance · payroll · report · settings (all database access)
  utils/       salaryCalculator · dateHelpers · excelExport · validation · format
supabase/
  migrations/  20261205000001_init.sql · 20261205000002_explicit_grants.sql · 20261206000001_auto_weekly_off.sql
  tests/       database tests
  seed.sql     first-time setup (company name, approve HR account)
```

## Known limitations

- One HR role. Every approved account has full access, and there are no read-only or department-level roles yet.
- No leave request or approval workflow, and no statutory deductions (by design for version 1).
- The time zone is fixed to India Standard Time for “today” and for blocking future dates.
- The logo is stored in the settings row (up to about 280 KB) rather than in Supabase Storage.
- Excel styling uses `xlsx-js-style`, a fork of SheetJS that adds cell styles. The app only writes spreadsheets and never reads uploaded files.
