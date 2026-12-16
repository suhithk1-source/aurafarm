-- Minimal stand-in for Supabase's auth schema and roles, for testing the migration on a
-- plain Postgres:  psql -f supabase/tests/auth_stub.sql -f supabase/migrations/*.sql ...
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public to anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
alter role service_role bypassrls;
grant usage on schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;  -- as on Supabase
