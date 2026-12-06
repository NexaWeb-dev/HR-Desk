-- HR Desk database tests. Run after 00_supabase_mock.sql and the migrations.
-- Uses November of last year so every date is in the past.
\set ON_ERROR_STOP 1
\pset pager off

create schema test;
grant usage, create on schema test to anon, authenticated;

create function test.eq(actual anyelement, expected anyelement, label text) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', label, expected, actual;
  end if;
  raise notice 'PASS: %', label;
end $$;

create function test.fails(sql text, expect_like text, label text) returns void
language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlerrm ilike '%' || expect_like || '%' then
      raise notice 'PASS: % (blocked: %)', label, sqlerrm;
      return;
    end if;
    raise exception 'FAIL: % (wrong error: %)', label, sqlerrm;
  end;
  raise exception 'FAIL: % (statement succeeded but should have failed)', label;
end $$;
grant execute on all functions in schema test to anon, authenticated;

-- Test month: November of last year (30 days, entirely in the past)
create function test.d(day int) returns date language sql immutable as
$$ select make_date(extract(year from now())::int - 1, 11, day) $$;
create function test.y() returns int language sql immutable as $$ select extract(year from now())::int - 1 $$;
grant execute on all functions in schema test to anon, authenticated;

-- Two auth users: the HR manager and someone who signed up but was never approved
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'hr@company.test'),
  ('22222222-2222-2222-2222-222222222222', 'stranger@example.test');
update public.profiles set role = 'hr_admin' where email = 'hr@company.test';

do $$ begin
  perform test.eq((select count(*)::int from public.profiles), 2, 'profiles are created automatically for new auth users');
  perform test.eq((select role from public.profiles where email = 'stranger@example.test'), 'pending', 'new users start without access');
end $$;

-- ---------------------------------------------------------------------
-- Act as the HR manager
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.employees (full_name, department, designation, monthly_salary, joining_date)
values ('Rohit Sharma', 'Operations', 'Supervisor', 10000, test.d(1) - 400),
       ('Sahil Verma', 'Sales', 'Executive', 15000, test.d(1) - 300),
       ('Priya Nair', 'Accounts', 'Accountant', 12000, test.d(1) - 200);

do $$ begin
  perform test.eq((select employee_code from public.employees where full_name = 'Rohit Sharma'), 'EMP001', 'employee IDs are generated (EMP001)');
  perform test.eq((select count(distinct employee_code)::int from public.employees), 3, 'employee IDs are unique');
end $$;

-- Helper to mark one employee for a range of days in the test month
create function test.mark(emp_name text, from_day int, to_day int, st text) returns void
language plpgsql as $$
declare d int;
begin
  for d in from_day..to_day loop
    perform public.save_attendance(test.d(d), jsonb_build_array(jsonb_build_object(
      'employee_id', (select id from public.employees where full_name = emp_name), 'status', st)));
  end loop;
end $$;
grant execute on function test.mark(text, int, int, text) to authenticated;

-- TEST 1: Rohit, ₹10,000, 28 present + 2 absent → ₹9,333.33
select test.mark('Rohit Sharma', 1, 28, 'present');
select test.mark('Rohit Sharma', 29, 30, 'absent');
do $$ declare c jsonb; begin
  c := public.calculate_payroll((select id from public.employees where full_name = 'Rohit Sharma'), test.y(), 11);
  perform test.eq((c ->> 'absent_days')::int, 2, 'TEST 1: Rohit has 2 absent days');
  perform test.eq((c ->> 'unpaid_deduction')::numeric, 666.67, 'TEST 1: deduction is ₹666.67');
  perform test.eq((c ->> 'net_salary')::numeric, 9333.33, 'TEST 1: Rohit net salary is ₹9,333.33');
  perform test.eq(c ->> 'status', 'ready', 'TEST 1: Rohit payroll is ready to finalise');
end $$;

-- TEST 2: Sahil, ₹15,000, 29 present + 1 half day → ₹14,750.00
select test.mark('Sahil Verma', 1, 29, 'present');
select test.mark('Sahil Verma', 30, 30, 'half_day');
do $$ declare c jsonb; begin
  c := public.calculate_payroll((select id from public.employees where full_name = 'Sahil Verma'), test.y(), 11);
  perform test.eq((c ->> 'half_day_deduction')::numeric, 250.00, 'TEST 2: half-day deduction is ₹250.00');
  perform test.eq((c ->> 'net_salary')::numeric, 14750.00, 'TEST 2: Sahil net salary is ₹14,750.00');
end $$;

-- TEST 3: Priya, ₹12,000, 28 present + 2 leave → unresolved leave policy, no deduction
select test.mark('Priya Nair', 1, 28, 'present');
select test.mark('Priya Nair', 29, 30, 'leave');
do $$ declare c jsonb; begin
  c := public.calculate_payroll((select id from public.employees where full_name = 'Priya Nair'), test.y(), 11);
  perform test.eq(c ->> 'status', 'leave_pending', 'TEST 3: Priya payroll shows unresolved leave policy');
  perform test.eq((c ->> 'pending_leave_days')::int, 2, 'TEST 3: 2 leave days are pending');
  perform test.eq((c ->> 'net_salary')::numeric, 12000.00, 'TEST 3: leave is not deducted automatically');
end $$;
select test.fails($$ select public.finalize_payroll(test.y(), 11, array[(select id from public.employees where full_name = 'Priya Nair')]) $$,
                  'unresolved pay policy', 'TEST 3: payroll with pending leave cannot be finalised');

-- Resolving leave: unpaid → deducted, paid → full salary
select public.set_leave_pay_status(array(select id from public.attendance where status = 'leave'), 'unpaid');
do $$ begin
  perform test.eq((public.calculate_payroll((select id from public.employees where full_name = 'Priya Nair'), test.y(), 11) ->> 'net_salary')::numeric,
                  11200.00, 'leave resolved as unpaid deducts 2 days (₹11,200.00)');
end $$;
select public.set_leave_pay_status(array(select id from public.attendance where status = 'leave'), 'paid');
do $$ begin
  perform test.eq((public.calculate_payroll((select id from public.employees where full_name = 'Priya Nair'), test.y(), 11) ->> 'net_salary')::numeric,
                  12000.00, 'leave resolved as paid keeps full salary');
  perform test.eq(public.calculate_payroll((select id from public.employees where full_name = 'Priya Nair'), test.y(), 11) ->> 'status',
                  'ready', 'resolved leave makes payroll ready');
end $$;
-- Re-saving the same leave day keeps the resolved pay status
select test.mark('Priya Nair', 29, 29, 'leave');
do $$ begin
  perform test.eq((select leave_pay_status from public.attendance a join public.employees e on e.id = a.employee_id
                   where e.full_name = 'Priya Nair' and a.attendance_date = test.d(29)), 'paid',
                  're-saving a leave day keeps its resolved pay status');
end $$;

-- TEST 4: saving twice for the same employee and date updates the row
select test.mark('Rohit Sharma', 5, 5, 'present');
select test.mark('Rohit Sharma', 5, 5, 'present');
do $$ begin
  perform test.eq((select count(*)::int from public.attendance a join public.employees e on e.id = a.employee_id
                   where e.full_name = 'Rohit Sharma' and a.attendance_date = test.d(5)), 1, 'TEST 4: one record after saving twice');
end $$;
select test.fails($$ insert into public.attendance (employee_id, attendance_date, status)
                    values ((select id from public.employees where full_name = 'Rohit Sharma'), test.d(5), 'absent') $$,
                  'attendance_one_per_day', 'TEST 4: a direct duplicate insert is rejected by the unique constraint');
do $$ begin
  perform test.eq((select count(*)::int from public.attendance), 90, 'exactly 30 records for each of the 3 employees');
end $$;

-- Adjustments need a reason and change the net salary
select test.fails($$ select public.save_payroll_adjustment((select id from public.employees where full_name = 'Sahil Verma'), test.y(), 11, 500, 0, '') $$,
                  'reason', 'an allowance without a reason is rejected');
select public.save_payroll_adjustment((select id from public.employees where full_name = 'Sahil Verma'), test.y(), 11, 500, 100, 'Festival bonus less canteen');
do $$ begin
  perform test.eq((public.calculate_payroll((select id from public.employees where full_name = 'Sahil Verma'), test.y(), 11) ->> 'net_salary')::numeric,
                  15150.00, 'allowance ₹500 and deduction ₹100 give ₹15,150.00');
end $$;
select public.save_payroll_adjustment((select id from public.employees where full_name = 'Sahil Verma'), test.y(), 11, 0, 0, null);

-- TEST 5: finalise, then change attendance → finalised payroll is unchanged
select public.finalize_payroll(test.y(), 11, array(select id from public.employees where full_name in ('Rohit Sharma', 'Sahil Verma')));
do $$ begin
  perform test.eq((select net_salary from public.payroll p join public.employees e on e.id = p.employee_id
                   where e.full_name = 'Rohit Sharma' and p.year = test.y() and p.month = 11), 9333.33, 'TEST 5: Rohit finalised at ₹9,333.33');
  perform test.eq((select jsonb_array_length(attendance_snapshot) from public.payroll p join public.employees e on e.id = p.employee_id
                   where e.full_name = 'Rohit Sharma' and p.year = test.y() and p.month = 11), 30, 'TEST 5: attendance snapshot stored with the payroll');
end $$;
select test.mark('Rohit Sharma', 29, 30, 'present');
do $$ begin
  perform test.eq((select net_salary from public.payroll p join public.employees e on e.id = p.employee_id
                   where e.full_name = 'Rohit Sharma' and p.year = test.y() and p.month = 11), 9333.33, 'TEST 5: finalised payroll unchanged after attendance edit');
  perform test.eq((public.calculate_payroll((select id from public.employees where full_name = 'Rohit Sharma'), test.y(), 11) ->> 'net_salary')::numeric,
                  10000.00, 'TEST 5: live calculation reflects the edit (₹10,000.00)');
end $$;
select test.fails($$ select public.finalize_payroll(test.y(), 11, array[(select id from public.employees where full_name = 'Rohit Sharma')]) $$,
                  'already finalised', 'finalised payroll cannot be finalised again');
select test.fails($$ select public.save_payroll_adjustment((select id from public.employees where full_name = 'Rohit Sharma'), test.y(), 11, 100, 0, 'late bonus') $$,
                  'Reopen it', 'adjustments are blocked on finalised payroll');
select test.fails($$ update public.payroll set net_salary = 1 $$, 'permission denied', 'HR cannot edit payroll rows directly (only through finalize/reopen)');
select test.fails($$ select public.reopen_payroll((select p.id from public.payroll p join public.employees e on e.id = p.employee_id where e.full_name = 'Rohit Sharma'), 'oops') $$,
                  'at least 10 characters', 'reopening needs a written reason');
select public.reopen_payroll((select p.id from public.payroll p join public.employees e on e.id = p.employee_id where e.full_name = 'Rohit Sharma'),
                             'Attendance for 29-30 corrected after review');
do $$ begin
  perform test.eq((select status from public.payroll p join public.employees e on e.id = p.employee_id where e.full_name = 'Rohit Sharma'), 'reopened', 'payroll reopened');
  perform test.eq((select count(*)::int from public.audit_logs where action = 'payroll_reopen'), 1, 'reopening is written to the audit log');
end $$;
select public.finalize_payroll(test.y(), 11, array[(select id from public.employees where full_name = 'Rohit Sharma')]);
do $$ begin
  perform test.eq((select net_salary from public.payroll p join public.employees e on e.id = p.employee_id where e.full_name = 'Rohit Sharma'), 10000.00, 're-finalised with corrected attendance');
end $$;

-- Joining and leaving mid-month
insert into public.employees (full_name, department, designation, monthly_salary, joining_date)
values ('Neha Joshi', 'Sales', 'Executive', 30000, test.d(16));
insert into public.employees (full_name, department, designation, monthly_salary, joining_date, employment_end_date, is_active)
values ('Arjun Rao', 'Operations', 'Driver', 9000, test.d(1) - 500, test.d(10), false);
select test.fails($$ select test.mark('Neha Joshi', 15, 15, 'present') $$, 'before their joining date', 'attendance before the joining date is rejected');
select test.fails($$ select test.mark('Arjun Rao', 11, 11, 'present') $$, 'after their employment end date', 'attendance after the end date is rejected');
select test.mark('Neha Joshi', 16, 30, 'present');
select test.mark('Arjun Rao', 1, 10, 'present');
do $$ declare c jsonb; begin
  c := public.calculate_payroll((select id from public.employees where full_name = 'Neha Joshi'), test.y(), 11);
  perform test.eq((c ->> 'eligible_days')::int, 15, 'joiner on the 16th is eligible for 15 days');
  perform test.eq((c ->> 'net_salary')::numeric, 15000.00, 'joiner on the 16th is paid 15/30 of ₹30,000');
  c := public.calculate_payroll((select id from public.employees where full_name = 'Arjun Rao'), test.y(), 11);
  perform test.eq((c ->> 'net_salary')::numeric, 3000.00, 'leaver on the 10th is paid 10/30 of ₹9,000');
  perform test.eq(c ->> 'status', 'ready', 'leaver payroll is complete');
  perform test.eq((public.calculate_payroll((select id from public.employees where full_name = 'Arjun Rao'), test.y(), 12) ->> 'eligible')::boolean,
                  false, 'leaver is not payable in the following month');
end $$;

-- Rounding parity with src/utils/salaryCalculator.js (same case as the JS unit test)
insert into public.employees (full_name, department, designation, monthly_salary, joining_date)
values ('Odd Salary', 'Accounts', 'Clerk', 12345.67, test.d(1) - 30);
select test.mark('Odd Salary', 1, 27, 'present');
select test.mark('Odd Salary', 28, 28, 'absent');
select test.mark('Odd Salary', 29, 30, 'half_day');
do $$ declare c jsonb; begin
  c := public.calculate_payroll((select id from public.employees where full_name = 'Odd Salary'), test.y(), 11);
  perform test.eq((c ->> 'unpaid_deduction')::numeric, 411.52, 'parity: ₹12,345.67 one absent day = ₹411.52');
  perform test.eq((c ->> 'half_day_deduction')::numeric, 411.52, 'parity: two half days = ₹411.52');
  perform test.eq((c ->> 'net_salary')::numeric, 11522.63, 'parity: net ₹11,522.63 matches the JavaScript calculator');
end $$;

-- Missing attendance is never assumed
insert into public.employees (full_name, department, designation, monthly_salary, joining_date)
values ('Kiran Das', 'Accounts', 'Clerk', 8000, test.d(1) - 30);
select test.mark('Kiran Das', 1, 20, 'present');
do $$ declare c jsonb; begin
  c := public.calculate_payroll((select id from public.employees where full_name = 'Kiran Das'), test.y(), 11);
  perform test.eq(c ->> 'status', 'incomplete', 'missing days mark payroll incomplete');
  perform test.eq((c ->> 'missing_days')::int, 10, '10 unrecorded days reported');
end $$;
select test.fails($$ select public.finalize_payroll(test.y(), 11, array[(select id from public.employees where full_name = 'Kiran Das')]) $$,
                  'without attendance', 'incomplete payroll cannot be finalised');

-- Other guards
select test.fails($$ select public.save_attendance(current_date + 2, '[]'::jsonb) $$, 'future date', 'attendance cannot be marked for a future date');
select test.fails($$ delete from public.employees where full_name = 'Rohit Sharma' $$, 'foreign key', 'employees with records cannot be deleted');
insert into public.employees (full_name, department, designation, monthly_salary, joining_date)
values ('Temp Entry', 'Sales', 'Intern', 1000, current_date);
delete from public.employees where full_name = 'Temp Entry';
do $$ begin
  perform test.eq((select count(*)::int from public.employees where full_name = 'Temp Entry'), 0, 'an employee without records can be deleted');
  perform test.eq((select count(*)::int from public.audit_logs where entity = 'attendance' and action = 'update') > 0, true, 'attendance edits are audited');
  perform test.eq((select created_by from public.attendance limit 1), '11111111-1111-1111-1111-111111111111'::uuid, 'attendance records who created them');
end $$;
select test.fails($$ insert into public.employees (full_name, department, designation, monthly_salary, joining_date) values ('Bad Salary', 'Sales', 'X', -5, current_date) $$,
                  'check constraint', 'negative salary is rejected');
select test.fails($$ delete from public.audit_logs $$, 'permission denied', 'audit log cannot be deleted (append only)');
select test.fails($$ update public.audit_logs set action = 'x' $$, 'permission denied', 'audit log cannot be edited');

-- ---------------------------------------------------------------------
-- TEST 6b: Sundays (weekly off) are marked automatically, never cut pay
-- Uses October of last year. Weekly off days default to Sunday.
-- ---------------------------------------------------------------------
insert into public.employees (full_name, department, designation, monthly_salary, joining_date)
values ('Sunday Tester', 'Operations', 'Operator', 31000, make_date(test.y(), 10, 1));

create function test.oct_days(sundays boolean) returns setof date language sql stable as $$
  select g::date from generate_series(make_date(test.y(), 10, 1), make_date(test.y(), 10, 31), interval '1 day') g
  where (extract(dow from g) = 0) = sundays
$$;
grant execute on function test.oct_days(boolean) to authenticated;

-- HR marks the first Sunday as Present (they worked); it must be kept
select public.save_attendance((select min(d) from test.oct_days(true) d), jsonb_build_array(jsonb_build_object(
  'employee_id', (select id from public.employees where full_name = 'Sunday Tester'), 'status', 'present')));

do $$
declare
  emp uuid := (select id from public.employees where full_name = 'Sunday Tester');
  sundays int := (select count(*)::int from test.oct_days(true));
  calc jsonb;
  d date;
begin
  perform test.eq(public.apply_weekly_offs(make_date(test.y(), 10, 1), make_date(test.y(), 10, 31)) > 0, true,
                  'TEST 6b: weekly offs are filled automatically');
  perform test.eq((select count(*)::int from public.attendance where employee_id = emp and status = 'weekly_off'), sundays - 1,
                  'TEST 6b: every unmarked Sunday becomes Weekly Off');
  perform test.eq((select status from public.attendance where employee_id = emp and attendance_date = (select min(x) from test.oct_days(true) x)),
                  'present', 'TEST 6b: a Sunday HR marked Present is not overwritten');
  perform test.eq((select count(*)::int from public.attendance a where employee_id = emp and extract(dow from a.attendance_date) <> 0), 0,
                  'TEST 6b: other weekdays are left for HR to mark');
  perform test.eq((select remarks from public.attendance where employee_id = emp and status = 'weekly_off' limit 1), 'Auto: weekly off',
                  'TEST 6b: auto-marked days carry a note');
  perform test.eq(public.apply_weekly_offs(make_date(test.y(), 10, 1), make_date(test.y(), 10, 31)), 0,
                  'TEST 6b: running it again changes nothing');
  perform public.apply_weekly_offs(public.company_today(), public.company_today() + 14);
  perform test.eq((select count(*)::int from public.attendance where attendance_date > public.company_today()), 0,
                  'TEST 6b: future dates are never marked');

  -- HR marks every working day Present: full salary, nothing cut for Sundays
  for d in select x from test.oct_days(false) x loop
    perform public.save_attendance(d, jsonb_build_array(jsonb_build_object('employee_id', emp, 'status', 'present')));
  end loop;
  calc := public.calculate_payroll(emp, test.y(), 10);
  perform test.eq(calc ->> 'status', 'ready', 'TEST 6b: month is complete without HR marking Sundays');
  perform test.eq((calc ->> 'missing_days')::int, 0, 'TEST 6b: no unmarked days');
  perform test.eq((calc ->> 'net_salary')::numeric, 31000.00, 'TEST 6b: weekly offs are paid (full ₹31,000)');
end $$;

reset role;

-- ---------------------------------------------------------------------
-- TEST 7: a signed-in user who is not the HR manager sees nothing
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  perform test.eq((select count(*)::int from public.employees), 0, 'TEST 7: unapproved user sees no employees');
  perform test.eq((select count(*)::int from public.attendance), 0, 'TEST 7: unapproved user sees no attendance');
  perform test.eq((select count(*)::int from public.payroll), 0, 'TEST 7: unapproved user sees no payroll');
  perform test.eq((select count(*)::int from public.audit_logs), 0, 'TEST 7: unapproved user sees no audit log');
  perform test.eq((select count(*)::int from public.company_settings), 0, 'TEST 7: unapproved user sees no settings');
  perform test.eq((select count(*)::int from public.profiles), 1, 'TEST 7: unapproved user sees only their own profile');
end $$;
select test.fails($$ insert into public.employees (full_name, department, designation, monthly_salary, joining_date) values ('Hacker', 'X', 'X', 1, current_date) $$,
                  'row-level security', 'TEST 7: unapproved user cannot add employees');
select test.fails($$ select public.save_attendance(current_date, '[]'::jsonb) $$, 'Not authorised', 'TEST 7: unapproved user cannot save attendance');
select test.fails($$ select public.calculate_payroll((select id from public.employees limit 1), 2026, 1) $$, 'Not authorised', 'TEST 7: unapproved user cannot calculate payroll');
select test.fails($$ select public.apply_weekly_offs(current_date - 30, current_date) $$, 'Not authorised', 'TEST 7: unapproved user cannot auto-mark weekly offs');
select test.fails($$ update public.profiles set role = 'hr_admin' where id = auth.uid() $$, 'permission denied', 'TEST 7: user cannot promote themselves');
reset role;
do $$ begin
  perform test.eq((select role from public.profiles where email = 'stranger@example.test'), 'pending', 'TEST 7: self-promotion has no effect');
end $$;

-- ---------------------------------------------------------------------
-- TEST 7b: the anonymous role (no session) is refused outright
-- ---------------------------------------------------------------------
set role anon;
reset request.jwt.claim.sub;
select test.fails($$ select count(*) from public.employees $$, 'permission denied', 'TEST 7: anonymous request is refused (employees)');
select test.fails($$ select count(*) from public.payroll $$, 'permission denied', 'TEST 7: anonymous request is refused (payroll)');
select test.fails($$ select public.save_attendance(current_date, '[]'::jsonb) $$, 'permission denied', 'TEST 7: anonymous request is refused (functions)');
reset role;

\echo ALL DATABASE TESTS PASSED
