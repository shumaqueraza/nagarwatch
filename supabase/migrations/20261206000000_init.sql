-- NagarWatch migration 00: schema bootstrap.
-- Extensions and baseline privileges used by later migrations.
-- gen_random_uuid(): built into PostgreSQL 13+, pgcrypto makes it explicit.
create extension if not exists pgcrypto;

-- Mirror the default Supabase schema privileges so the project also works
-- when migrations are applied to a database where they were not pre-set.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
