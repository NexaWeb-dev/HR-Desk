-- =====================================================================
-- HR Desk: explicit table privileges for signed-in users
--
-- Newer Supabase projects no longer grant the API roles access to new
-- tables automatically. Without these grants a signed-in user cannot even
-- read their own profile. Row Level Security still decides which rows are
-- visible: only the approved HR account sees company data.
-- The anonymous role (no session) is deliberately given nothing.
-- =====================================================================

grant usage on schema public to authenticated;

grant select                          on public.profiles         to authenticated;
grant select, update                  on public.company_settings to authenticated;
grant select, insert, update, delete  on public.employees        to authenticated;
grant select, insert, update          on public.attendance       to authenticated;
grant select, insert, delete          on public.holidays         to authenticated;
grant select                          on public.payroll          to authenticated;
grant select                          on public.audit_logs       to authenticated;
grant usage, select                   on sequence public.employee_code_seq to authenticated;

-- Make PostgREST pick up the change immediately
notify pgrst, 'reload schema';
