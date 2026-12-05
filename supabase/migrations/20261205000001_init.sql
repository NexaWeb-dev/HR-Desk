-- =====================================================================
-- HR Desk: initial schema
-- Tables: profiles, company_settings, employees, attendance, holidays,
--         payroll, audit_logs
-- Every table has Row Level Security. Only a profile with role
-- 'hr_admin' (and is_active) can read or change company data.
-- Payroll finalisation, reopening and bulk attendance saving go through
-- SECURITY DEFINER functions that re-check authorisation themselves.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Profiles: one row per auth user. New users start as 'pending' and
-- have no access until promoted to 'hr_admin' (see README).
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text,
  role        text not null default 'pending' check (role in ('pending', 'hr_admin')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create or replace function public.is_hr()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'hr_admin' and is_active
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Company settings (single row, id = 1)
-- ---------------------------------------------------------------------
create table public.company_settings (
  id                   smallint primary key default 1 check (id = 1),
  company_name         text not null default 'My Company' check (char_length(company_name) between 1 and 120),
  logo_data_url        text check (logo_data_url is null or (logo_data_url like 'data:image/%' and char_length(logo_data_url) <= 400000)),
  currency             text not null default 'INR' check (currency = 'INR'),
  timezone             text not null default 'Asia/Kolkata',
  payroll_method       text not null default 'fixed_30' check (payroll_method in ('fixed_30')),
  payroll_divisor      numeric(5,2) not null default 30 check (payroll_divisor > 0),
  default_working_days smallint not null default 26 check (default_working_days between 1 and 31),
  weekly_off_days      smallint[] not null default '{0}',      -- 0 = Sunday … 6 = Saturday
  attendance_statuses  text[] not null default '{present,absent,leave,half_day,weekly_off,holiday}',
  leave_pay_default    text not null default 'pending' check (leave_pay_default in ('pending', 'paid', 'unpaid')),
  updated_at           timestamptz not null default now(),
  updated_by           uuid references auth.users (id) on delete set null
);

insert into public.company_settings (id) values (1);

create trigger company_settings_updated_at before update on public.company_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Employees
-- ---------------------------------------------------------------------
create sequence public.employee_code_seq start 1;

create table public.employees (
  id                   uuid primary key default gen_random_uuid(),
  employee_code        text not null unique
                         default ('EMP' || lpad(nextval('public.employee_code_seq')::text, 3, '0')),
  full_name            text not null check (char_length(trim(full_name)) between 2 and 120),
  email                text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone                text check (phone is null or phone ~ '^[0-9+()\s-]{7,20}$'),
  department           text not null check (char_length(trim(department)) between 1 and 80),
  designation          text not null check (char_length(trim(designation)) between 1 and 80),
  monthly_salary       numeric(12,2) not null check (monthly_salary >= 0),
  joining_date         date not null,
  employment_end_date  date,
  is_active            boolean not null default true,
  notes                text check (notes is null or char_length(notes) <= 2000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint employees_end_after_join check (employment_end_date is null or employment_end_date >= joining_date)
);

create index employees_active_dept_idx on public.employees (is_active, department);
create index employees_name_idx on public.employees (lower(full_name));

create trigger employees_updated_at before update on public.employees
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Holidays
-- ---------------------------------------------------------------------
create table public.holidays (
  id            uuid primary key default gen_random_uuid(),
  holiday_date  date not null unique,
  name          text not null check (char_length(trim(name)) between 1 and 120),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Attendance: exactly one row per employee per date
-- ---------------------------------------------------------------------
create table public.attendance (
  id                uuid primary key default gen_random_uuid(),
  employee_id       uuid not null references public.employees (id) on delete restrict,
  attendance_date   date not null,
  status            text not null check (status in ('present', 'absent', 'leave', 'half_day', 'weekly_off', 'holiday')),
  remarks           text check (remarks is null or char_length(remarks) <= 500),
  -- How a LEAVE day affects pay. NULL for every other status.
  leave_pay_status  text check (leave_pay_status in ('pending', 'paid', 'unpaid')),
  -- Reserved for a future leave policy (casual, sick, earned …)
  leave_type        text check (leave_type in ('paid', 'unpaid', 'casual', 'sick', 'earned')),
  created_by        uuid references auth.users (id) on delete set null,
  updated_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint attendance_one_per_day unique (employee_id, attendance_date),
  constraint attendance_leave_pay_consistent check (
    (status = 'leave' and leave_pay_status is not null) or (status <> 'leave' and leave_pay_status is null)
  )
);

create index attendance_date_idx on public.attendance (attendance_date);

-- Keeps attendance consistent whichever way it is written
create or replace function public.attendance_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  emp public.employees%rowtype;
  leave_default text;
begin
  select * into emp from public.employees where id = new.employee_id;
  if not found then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  if new.attendance_date < emp.joining_date then
    raise exception 'Cannot mark attendance for % before their joining date (%)', emp.full_name, emp.joining_date
      using errcode = '22023';
  end if;
  if emp.employment_end_date is not null and new.attendance_date > emp.employment_end_date then
    raise exception 'Cannot mark attendance for % after their employment end date (%)', emp.full_name, emp.employment_end_date
      using errcode = '22023';
  end if;

  if new.status = 'leave' then
    if new.leave_pay_status is null then
      if tg_op = 'UPDATE' and old.status = 'leave' then
        new.leave_pay_status := old.leave_pay_status;      -- keep an already resolved decision
      else
        select leave_pay_default into leave_default from public.company_settings where id = 1;
        new.leave_pay_status := coalesce(leave_default, 'pending');
      end if;
    end if;
  else
    new.leave_pay_status := null;
    new.leave_type := null;
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_by := coalesce(new.updated_by, auth.uid());
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := auth.uid();
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger attendance_before_write
  before insert or update on public.attendance
  for each row execute function public.attendance_before_write();

-- ---------------------------------------------------------------------
-- Payroll: draft adjustments and finalised monthly snapshots
-- ---------------------------------------------------------------------
create table public.payroll (
  id                  uuid primary key default gen_random_uuid(),
  employee_id         uuid not null references public.employees (id) on delete restrict,
  month               integer not null check (month between 1 and 12),
  year                integer not null check (year between 2000 and 2100),
  status              text not null default 'draft' check (status in ('draft', 'finalized', 'reopened')),
  -- calculation snapshot (filled on finalisation)
  base_salary         numeric(12,2),
  daily_salary        numeric(12,6),
  period_start        date,
  period_end          date,
  eligible_days       integer,
  payable_base        numeric(12,2),
  present_days        numeric(5,2),
  absent_days         numeric(5,2),
  leave_days          numeric(5,2),
  paid_leave_days     numeric(5,2),
  unpaid_leave_days   numeric(5,2),
  half_days           numeric(5,2),
  weekly_offs         numeric(5,2),
  holidays            numeric(5,2),
  unpaid_deduction    numeric(12,2),
  half_day_deduction  numeric(12,2),
  deductions          numeric(12,2),            -- total of all deductions
  -- HR adjustments (editable while draft / reopened)
  allowances          numeric(12,2) not null default 0 check (allowances >= 0),
  other_deductions    numeric(12,2) not null default 0 check (other_deductions >= 0),
  adjustment_reason   text check (adjustment_reason is null or char_length(adjustment_reason) <= 500),
  net_salary          numeric(12,2),
  attendance_snapshot jsonb,
  finalized_at        timestamptz,
  finalized_by        uuid references auth.users (id) on delete set null,
  reopened_at         timestamptz,
  reopened_by         uuid references auth.users (id) on delete set null,
  reopen_reason       text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint payroll_one_per_month unique (employee_id, year, month),
  constraint payroll_adjustment_reason_required check (
    (allowances = 0 and other_deductions = 0) or char_length(trim(coalesce(adjustment_reason, ''))) >= 3
  )
);

create index payroll_period_idx on public.payroll (year, month);

create trigger payroll_updated_at before update on public.payroll
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Audit log (append only)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users (id) on delete set null,
  actor_email text,
  action      text not null,
  entity      text not null,
  entity_id   uuid,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id uuid, p_details jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, actor_email, action, entity, entity_id, details)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  diff jsonb := '{}'::jsonb;
  k text;
  o jsonb;
  n jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('create', tg_table_name, new.id, to_jsonb(new) - 'logo_data_url');
  elsif tg_op = 'DELETE' then
    perform public.write_audit('delete', tg_table_name, old.id, to_jsonb(old) - 'logo_data_url');
  else
    o := to_jsonb(old); n := to_jsonb(new);
    for k in select jsonb_object_keys(n) loop
      if k not in ('updated_at', 'updated_by', 'logo_data_url') and (o -> k) is distinct from (n -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('from', o -> k, 'to', n -> k));
      end if;
    end loop;
    if diff <> '{}'::jsonb then
      if tg_table_name = 'attendance' then
        diff := diff || jsonb_build_object('employee_id', new.employee_id, 'attendance_date', new.attendance_date);
      end if;
      perform public.write_audit('update', tg_table_name, case when tg_table_name = 'company_settings' then null else new.id end, diff);
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger employees_audit after insert or update or delete on public.employees
  for each row execute function public.audit_row_change();
create trigger attendance_audit after insert or update or delete on public.attendance
  for each row execute function public.audit_row_change();
create trigger holidays_audit after insert or delete on public.holidays
  for each row execute function public.audit_row_change();

create or replace function public.audit_settings_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  diff jsonb := '{}'::jsonb;
  k text;
begin
  for k in select jsonb_object_keys(to_jsonb(new)) loop
    if k not in ('updated_at', 'updated_by') and (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k) then
      diff := diff || jsonb_build_object(k, case when k = 'logo_data_url' then '"changed"'::jsonb
                                              else jsonb_build_object('from', to_jsonb(old) -> k, 'to', to_jsonb(new) -> k) end);
    end if;
  end loop;
  if diff <> '{}'::jsonb then
    perform public.write_audit('update', 'company_settings', null, diff);
  end if;
  return new;
end;
$$;

create trigger company_settings_audit after update on public.company_settings
  for each row execute function public.audit_settings_change();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.company_settings enable row level security;
alter table public.employees        enable row level security;
alter table public.attendance       enable row level security;
alter table public.holidays         enable row level security;
alter table public.payroll          enable row level security;
alter table public.audit_logs       enable row level security;

-- Profiles: a signed-in user may read their own profile (so the app can
-- tell them whether they have access). Nobody can change roles from the client.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: hr reads all" on public.profiles
  for select to authenticated using (public.is_hr());

create policy "settings: hr read" on public.company_settings
  for select to authenticated using (public.is_hr());
create policy "settings: hr update" on public.company_settings
  for update to authenticated using (public.is_hr()) with check (public.is_hr());

create policy "employees: hr read" on public.employees
  for select to authenticated using (public.is_hr());
create policy "employees: hr insert" on public.employees
  for insert to authenticated with check (public.is_hr());
create policy "employees: hr update" on public.employees
  for update to authenticated using (public.is_hr()) with check (public.is_hr());
-- Deleting is only possible while an employee has no attendance or payroll
-- (enforced by ON DELETE RESTRICT foreign keys).
create policy "employees: hr delete" on public.employees
  for delete to authenticated using (public.is_hr());

create policy "attendance: hr read" on public.attendance
  for select to authenticated using (public.is_hr());
create policy "attendance: hr insert" on public.attendance
  for insert to authenticated with check (public.is_hr());
create policy "attendance: hr update" on public.attendance
  for update to authenticated using (public.is_hr()) with check (public.is_hr());

create policy "holidays: hr read" on public.holidays
  for select to authenticated using (public.is_hr());
create policy "holidays: hr insert" on public.holidays
  for insert to authenticated with check (public.is_hr());
create policy "holidays: hr delete" on public.holidays
  for delete to authenticated using (public.is_hr());

-- Payroll rows are only written by the functions below.
create policy "payroll: hr read" on public.payroll
  for select to authenticated using (public.is_hr());

create policy "audit: hr read" on public.audit_logs
  for select to authenticated using (public.is_hr());

-- Belt and braces: the anonymous role gets nothing at all.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant usage on sequence public.employee_code_seq to authenticated;

-- ---------------------------------------------------------------------
-- Helper: today's date in the company time zone
-- ---------------------------------------------------------------------
create or replace function public.company_today()
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (now() at time zone coalesce((select timezone from public.company_settings where id = 1), 'Asia/Kolkata'))::date;
$$;

-- ---------------------------------------------------------------------
-- Bulk attendance save (atomic upsert, one row per employee per date)
-- p_entries: [{ "employee_id": uuid, "status": text, "remarks": text|null }]
-- ---------------------------------------------------------------------
create or replace function public.save_attendance(p_date date, p_entries jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  saved integer := 0;
  e record;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if p_date is null then
    raise exception 'A date is required' using errcode = '22023';
  end if;
  if p_date > public.company_today() then
    raise exception 'Attendance cannot be marked for a future date' using errcode = '22023';
  end if;
  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Entries must be a list' using errcode = '22023';
  end if;

  for e in
    select x.employee_id, x.status, nullif(trim(x.remarks), '') as remarks
    from jsonb_to_recordset(p_entries) as x(employee_id uuid, status text, remarks text)
  loop
    if e.employee_id is null or e.status is null then
      raise exception 'Every entry needs an employee and a status' using errcode = '22023';
    end if;
    insert into public.attendance as a (employee_id, attendance_date, status, remarks)
    values (e.employee_id, p_date, e.status, e.remarks)
    on conflict (employee_id, attendance_date) do update
      set status = excluded.status,
          remarks = excluded.remarks,
          leave_pay_status = case when excluded.status = 'leave' and a.status = 'leave' then a.leave_pay_status else null end
      where a.status is distinct from excluded.status or a.remarks is distinct from excluded.remarks;
    saved := saved + 1;
  end loop;
  return saved;
end;
$$;

-- Resolve how LEAVE days are paid (paid / unpaid / pending)
create or replace function public.set_leave_pay_status(p_attendance_ids uuid[], p_status text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'paid', 'unpaid') then
    raise exception 'Invalid leave pay status' using errcode = '22023';
  end if;
  update public.attendance set leave_pay_status = p_status
  where id = any (p_attendance_ids) and status = 'leave' and leave_pay_status is distinct from p_status;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------------------------------------------------------------------
-- Payroll calculation (authoritative; mirrored by src/utils/salaryCalculator.js)
--
-- Fixed 30-day method:
--   daily salary        = monthly salary / 30
--   full month employed → payable base = monthly salary
--   partial month       → payable base = monthly salary × min(days employed, 30) / 30
--   unpaid deduction    = (absent + unpaid leave days) × monthly / 30
--   half-day deduction  = half days × monthly / 60
--   net                 = payable base − deductions + allowances − other deductions
-- Each money amount is rounded to 2 decimals (half away from zero).
-- ---------------------------------------------------------------------
create or replace function public.calculate_payroll(p_employee_id uuid, p_year integer, p_month integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  emp public.employees%rowtype;
  divisor numeric;
  m_start date := make_date(p_year, p_month, 1);
  m_end date := (make_date(p_year, p_month, 1) + interval '1 month - 1 day')::date;
  p_start date;
  p_end date;
  eligible integer;
  full_month boolean;
  c record;
  adj public.payroll%rowtype;
  payable numeric;
  unpaid_ded numeric;
  half_ded numeric;
  allow numeric := 0;
  other numeric := 0;
  missing integer;
  result_status text;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  select * into emp from public.employees where id = p_employee_id;
  if not found then
    raise exception 'Employee not found' using errcode = 'P0002';
  end if;
  select payroll_divisor into divisor from public.company_settings where id = 1;
  divisor := coalesce(divisor, 30);

  p_start := greatest(m_start, emp.joining_date);
  p_end := least(m_end, coalesce(emp.employment_end_date, m_end));
  if p_start > p_end then
    return jsonb_build_object('eligible', false, 'employee_id', emp.id);
  end if;
  eligible := p_end - p_start + 1;
  full_month := (p_start = m_start and p_end = m_end);

  select
    count(*) filter (where status = 'present')                                   as present,
    count(*) filter (where status = 'absent')                                    as absent,
    count(*) filter (where status = 'half_day')                                  as half,
    count(*) filter (where status = 'leave')                                     as leave,
    count(*) filter (where status = 'leave' and leave_pay_status = 'paid')       as leave_paid,
    count(*) filter (where status = 'leave' and leave_pay_status = 'unpaid')     as leave_unpaid,
    count(*) filter (where status = 'leave' and leave_pay_status = 'pending')    as leave_pending,
    count(*) filter (where status = 'weekly_off')                                as weekly_off,
    count(*) filter (where status = 'holiday')                                   as holiday,
    count(*)                                                                     as recorded
  into c
  from public.attendance
  where employee_id = emp.id and attendance_date between p_start and p_end;

  select * into adj from public.payroll where employee_id = emp.id and year = p_year and month = p_month;
  if found then
    allow := adj.allowances;
    other := adj.other_deductions;
  end if;

  payable := case when full_month then emp.monthly_salary
                  else round(emp.monthly_salary * least(eligible, divisor) / divisor, 2) end;
  unpaid_ded := round(emp.monthly_salary * (c.absent + c.leave_unpaid) / divisor, 2);
  half_ded := round(emp.monthly_salary * c.half / (divisor * 2), 2);
  missing := eligible - c.recorded;

  result_status := case
    when missing > 0 then 'incomplete'
    when c.leave_pending > 0 then 'leave_pending'
    when payable - unpaid_ded - half_ded + allow - other < 0 then 'negative'
    else 'ready' end;

  return jsonb_build_object(
    'eligible', true,
    'employee_id', emp.id,
    'base_salary', emp.monthly_salary,
    'daily_salary', round(emp.monthly_salary / divisor, 6),
    'period_start', p_start,
    'period_end', p_end,
    'eligible_days', eligible,
    'full_month', full_month,
    'payable_base', payable,
    'present_days', c.present,
    'absent_days', c.absent,
    'leave_days', c.leave,
    'paid_leave_days', c.leave_paid,
    'unpaid_leave_days', c.leave_unpaid,
    'pending_leave_days', c.leave_pending,
    'half_days', c.half,
    'weekly_offs', c.weekly_off,
    'holidays', c.holiday,
    'recorded_days', c.recorded,
    'missing_days', missing,
    'unpaid_deduction', unpaid_ded,
    'half_day_deduction', half_ded,
    'allowances', allow,
    'other_deductions', other,
    'deductions', unpaid_ded + half_ded + other,
    'net_salary', payable - unpaid_ded - half_ded + allow - other,
    'status', result_status
  );
end;
$$;

-- Save allowances / other deductions while payroll is not finalised
create or replace function public.save_payroll_adjustment(
  p_employee_id uuid, p_year integer, p_month integer,
  p_allowances numeric, p_other_deductions numeric, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing public.payroll%rowtype;
  rid uuid;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if coalesce(p_allowances, 0) < 0 or coalesce(p_other_deductions, 0) < 0 then
    raise exception 'Amounts cannot be negative' using errcode = '22023';
  end if;
  if (coalesce(p_allowances, 0) > 0 or coalesce(p_other_deductions, 0) > 0)
     and char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Please give a reason for the adjustment' using errcode = '22023';
  end if;
  select * into existing from public.payroll where employee_id = p_employee_id and year = p_year and month = p_month;
  if found and existing.status = 'finalized' then
    raise exception 'Payroll is finalised. Reopen it before changing adjustments.' using errcode = '55000';
  end if;

  insert into public.payroll (employee_id, year, month, allowances, other_deductions, adjustment_reason)
  values (p_employee_id, p_year, p_month, round(coalesce(p_allowances, 0), 2), round(coalesce(p_other_deductions, 0), 2), nullif(trim(p_reason), ''))
  on conflict (employee_id, year, month) do update
    set allowances = excluded.allowances,
        other_deductions = excluded.other_deductions,
        adjustment_reason = excluded.adjustment_reason
  returning id into rid;

  perform public.write_audit('payroll_adjustment', 'payroll', rid, jsonb_build_object(
    'employee_id', p_employee_id, 'year', p_year, 'month', p_month,
    'allowances', round(coalesce(p_allowances, 0), 2), 'other_deductions', round(coalesce(p_other_deductions, 0), 2),
    'reason', p_reason));
  return rid;
end;
$$;

-- Finalise payroll for the given employees. All-or-nothing.
create or replace function public.finalize_payroll(p_year integer, p_month integer, p_employee_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  eid uuid;
  calc jsonb;
  snap jsonb;
  existing public.payroll%rowtype;
  rid uuid;
  n integer := 0;
  name text;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if make_date(p_year, p_month, 1) > public.company_today() then
    raise exception 'Cannot finalise payroll for a future month' using errcode = '22023';
  end if;

  foreach eid in array p_employee_ids loop
    select full_name into name from public.employees where id = eid;
    calc := public.calculate_payroll(eid, p_year, p_month);
    if not (calc ->> 'eligible')::boolean then
      raise exception '% was not employed in this month', name using errcode = '22023';
    end if;
    if calc ->> 'status' = 'incomplete' then
      raise exception '% has % day(s) without attendance', name, calc ->> 'missing_days' using errcode = '22023';
    end if;
    if calc ->> 'status' = 'leave_pending' then
      raise exception '% has leave days with an unresolved pay policy', name using errcode = '22023';
    end if;
    if calc ->> 'status' = 'negative' then
      raise exception 'Net salary for % would be negative', name using errcode = '22023';
    end if;

    select * into existing from public.payroll where employee_id = eid and year = p_year and month = p_month for update;
    if found and existing.status = 'finalized' then
      raise exception 'Payroll for % is already finalised', name using errcode = '55000';
    end if;

    select coalesce(jsonb_agg(jsonb_build_object('date', attendance_date, 'status', status,
                                                  'leave_pay_status', leave_pay_status, 'remarks', remarks)
                              order by attendance_date), '[]'::jsonb)
    into snap
    from public.attendance
    where employee_id = eid and attendance_date between (calc ->> 'period_start')::date and (calc ->> 'period_end')::date;

    insert into public.payroll as p (
      employee_id, year, month, status, base_salary, daily_salary, period_start, period_end, eligible_days,
      payable_base, present_days, absent_days, leave_days, paid_leave_days, unpaid_leave_days, half_days,
      weekly_offs, holidays, unpaid_deduction, half_day_deduction, deductions, net_salary,
      attendance_snapshot, finalized_at, finalized_by)
    values (
      eid, p_year, p_month, 'finalized',
      (calc ->> 'base_salary')::numeric, (calc ->> 'daily_salary')::numeric,
      (calc ->> 'period_start')::date, (calc ->> 'period_end')::date, (calc ->> 'eligible_days')::integer,
      (calc ->> 'payable_base')::numeric, (calc ->> 'present_days')::numeric, (calc ->> 'absent_days')::numeric,
      (calc ->> 'leave_days')::numeric, (calc ->> 'paid_leave_days')::numeric, (calc ->> 'unpaid_leave_days')::numeric,
      (calc ->> 'half_days')::numeric, (calc ->> 'weekly_offs')::numeric, (calc ->> 'holidays')::numeric,
      (calc ->> 'unpaid_deduction')::numeric, (calc ->> 'half_day_deduction')::numeric,
      (calc ->> 'deductions')::numeric, (calc ->> 'net_salary')::numeric,
      snap, now(), auth.uid())
    on conflict (employee_id, year, month) do update set
      status = 'finalized', base_salary = excluded.base_salary, daily_salary = excluded.daily_salary,
      period_start = excluded.period_start, period_end = excluded.period_end, eligible_days = excluded.eligible_days,
      payable_base = excluded.payable_base, present_days = excluded.present_days, absent_days = excluded.absent_days,
      leave_days = excluded.leave_days, paid_leave_days = excluded.paid_leave_days,
      unpaid_leave_days = excluded.unpaid_leave_days, half_days = excluded.half_days,
      weekly_offs = excluded.weekly_offs, holidays = excluded.holidays,
      unpaid_deduction = excluded.unpaid_deduction, half_day_deduction = excluded.half_day_deduction,
      deductions = excluded.deductions, net_salary = excluded.net_salary,
      attendance_snapshot = excluded.attendance_snapshot, finalized_at = excluded.finalized_at,
      finalized_by = excluded.finalized_by
    returning id into rid;

    perform public.write_audit('payroll_finalize', 'payroll', rid, jsonb_build_object(
      'employee_id', eid, 'year', p_year, 'month', p_month, 'net_salary', calc -> 'net_salary'));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Reopen a finalised payroll. Requires a written reason; the previous
-- snapshot is preserved in the audit log.
create or replace function public.reopen_payroll(p_payroll_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.payroll%rowtype;
begin
  if not public.is_hr() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Please explain why the payroll is being reopened (at least 10 characters)' using errcode = '22023';
  end if;
  select * into p from public.payroll where id = p_payroll_id for update;
  if not found or p.status <> 'finalized' then
    raise exception 'Only finalised payroll can be reopened' using errcode = '55000';
  end if;
  perform public.write_audit('payroll_reopen', 'payroll', p.id, jsonb_build_object(
    'reason', trim(p_reason), 'previous_snapshot', to_jsonb(p)));
  update public.payroll
     set status = 'reopened', reopened_at = now(), reopened_by = auth.uid(), reopen_reason = trim(p_reason)
   where id = p.id;
end;
$$;

-- Function permissions: nothing for anonymous users
revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_hr() to authenticated;
grant execute on function public.company_today() to authenticated;
grant execute on function public.save_attendance(date, jsonb) to authenticated;
grant execute on function public.set_leave_pay_status(uuid[], text) to authenticated;
grant execute on function public.calculate_payroll(uuid, integer, integer) to authenticated;
grant execute on function public.save_payroll_adjustment(uuid, integer, integer, numeric, numeric, text) to authenticated;
grant execute on function public.finalize_payroll(integer, integer, uuid[]) to authenticated;
grant execute on function public.reopen_payroll(uuid, text) to authenticated;
