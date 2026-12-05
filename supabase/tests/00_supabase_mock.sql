-- Minimal stand-in for the parts of Supabase the migration relies on.
-- Used only for local testing against a plain PostgreSQL server.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);

-- Supabase reads the user id from the request JWT; tests set it with
--   set request.jwt.claim.sub = '<uuid>';
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Newer Supabase projects do NOT grant table access to the API roles
-- automatically, so the mock doesn't either: the migrations must grant
-- everything they need explicitly. (Function execute is still granted by
-- default in Postgres, which the migration revokes from anon.)
grant usage on schema public to anon, authenticated, service_role;
