-- =====================================================================
-- HR Desk: first-time setup (run in Supabase → SQL Editor AFTER the
-- migration in supabase/migrations/).
--
-- This file contains no demo employees or attendance: HR Desk starts
-- empty and every number comes from records you enter.
-- =====================================================================

-- 1. Your company name (shown in the sidebar and on every report)
update public.company_settings
   set company_name = 'Dyneton'          -- ← change this
 where id = 1;

-- 2. Approve the HR account.
--    First create the user in Supabase → Authentication → Users →
--    "Add user" (email + password, tick "Auto Confirm User").
--    Then run this with that email address:
--    (Also works if the user was created before the migration was run.)
insert into public.profiles (id, email, full_name, role, is_active)
select id, email, 'HR Manager', 'hr_admin', true     -- ← optional display name
  from auth.users
 where lower(email) = lower('dhananjaykushwah134@gmail.com')    -- ← change this
on conflict (id) do update set role = 'hr_admin', is_active = true;

-- 3. Check: this should show your email with role = 'hr_admin'.
--    If it returns no rows, the email above doesn't match any user in
--    Authentication → Users.
select u.email, p.role, p.is_active
  from auth.users u left join public.profiles p on p.id = u.id;

-- Optional: company holidays for the year (edit or add more; you can also
-- manage these in the app under Settings → Holidays)
-- insert into public.holidays (holiday_date, name) values
--   ('2026-01-26', 'Republic Day'),
--   ('2026-08-15', 'Independence Day'),
--   ('2026-10-02', 'Gandhi Jayanti');

-- To remove someone's access later:
--   update public.profiles set is_active = false where email = 'someone@company.com';
