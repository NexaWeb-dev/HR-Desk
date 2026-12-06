-- =====================================================================
-- HR Desk: automatic weekly offs
--
-- Days listed in company_settings.weekly_off_days (Sunday by default) are
-- marked 'weekly_off' automatically, so HR only marks the working days.
-- Weekly off is a paid day, so it never reduces salary.
--
-- * Only fills days that have NO attendance yet: anything HR marked
--   (for example Present for someone who worked on Sunday) is kept.
-- * Never marks a future date, a day before joining or after the
--   employment end date.
-- * Skips months whose payroll is already finalised for that employee.
-- * Covers at most 366 days per call.
-- The app calls it before it reads attendance, so the days are filled as
-- soon as anyone opens the attendance, payroll, report or dashboard pages.
-- =====================================================================

create or replace function public.apply_weekly_offs(p_from date, p_to date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  offs smallint[];
  upto date;
  since date;
  n integer;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if p_from is null or p_to is null then
    raise exception 'A date range is required' using errcode = '22023';
  end if;

  select weekly_off_days into offs from public.company_settings where id = 1;
  if offs is null or cardinality(offs) = 0 then
    return 0;
  end if;

  upto := least(p_to, public.company_today());
  since := greatest(p_from, upto - 365);
  if since > upto then
    return 0;
  end if;

  insert into public.attendance (employee_id, attendance_date, status, remarks)
  select e.id, d.day, 'weekly_off', 'Auto: weekly off'
  from public.employees e
  cross join lateral (
    select g::date as day
    from generate_series(greatest(since, e.joining_date),
                         least(upto, coalesce(e.employment_end_date, upto)),
                         interval '1 day') as g
  ) d
  where extract(dow from d.day)::smallint = any (offs)
    and not exists (
      select 1 from public.attendance a
      where a.employee_id = e.id and a.attendance_date = d.day)
    and not exists (
      select 1 from public.payroll p
      where p.employee_id = e.id and p.status = 'finalized'
        and p.year = extract(year from d.day)::int and p.month = extract(month from d.day)::int)
  on conflict (employee_id, attendance_date) do nothing;

  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.apply_weekly_offs(date, date) from public, anon;
grant execute on function public.apply_weekly_offs(date, date) to authenticated;

notify pgrst, 'reload schema';
