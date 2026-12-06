-- NagarWatch local smoke-test stub. LOCAL TESTS ONLY - never applied to a
-- real Supabase project (Supabase provides all of this natively).
--
-- Mimics the small part of the Supabase environment that NagarWatch
-- migrations rely on:
--   * roles: anon / authenticated / service_role
--   * schema auth with auth.users + auth.uid()
--   * schema storage with buckets / objects / foldername()
--
-- auth.uid() reads the same GUC that PostgREST sets (request.jwt.claim.sub),
-- so tests can simulate an authenticated user with:
--   set role authenticated;
--   set request.jwt.claim.sub = '<user uuid>';

create role anon nologin;
create role authenticated nologin;
-- Supabase's service_role has BYPASSRLS; mirror that locally.
create role service_role nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;

-- auth schema ------------------------------------------------------------------
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

-- storage schema ----------------------------------------------------------------
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now()
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);

create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  v_parts text[];
begin
  select coalesce(array_agg(p), '{}') into v_parts
  from unnest(string_to_array(name, '/')) p
  where p <> '';
  return v_parts;
end;
$$;

alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant select, insert, update, delete on storage.objects to service_role;
grant select on storage.buckets to anon, authenticated, service_role;

-- Smoke-test scaffolding ------------------------------------------------------
create schema smoke;
grant usage on schema smoke to authenticated, service_role;

create table smoke.results (
  id serial primary key,
  name text not null,
  passed boolean not null,
  detail text
);
grant select, insert, update, delete on smoke.results to authenticated, service_role;
grant usage, select on all sequences in schema smoke to authenticated, service_role;

-- Shared key/value context for test runs (readable by all test roles, so
-- ids created as citizen A are usable inside service_role chunks).
create table smoke.ctx (
  k text primary key,
  v text
);
grant select, insert, update, delete on smoke.ctx to authenticated, service_role;

create or replace function smoke.val(p_key text)
returns text
language sql
stable
as $$
  select v from smoke.ctx where k = p_key;
$$;
grant execute on function smoke.val(text) to authenticated, service_role;

create or replace function smoke.record(p_name text, p_passed boolean, p_detail text default null)
returns void
language sql
as $$
  insert into smoke.results (name, passed, detail) values (p_name, p_passed, p_detail);
$$;

-- Assert a boolean condition.
create or replace function smoke.assert(p_condition boolean, p_name text, p_detail text default null)
returns void
language plpgsql
as $$
begin
  perform smoke.record(p_name, p_condition is true, p_detail);
end;
$$;

-- Assert that a dynamic SQL statement fails with the expected code.
--   expected 'PG:<substring>'  -> plain PostgreSQL error containing substring
--   otherwise                  -> app_error JSON with code == expected
create or replace function smoke.expect_error(p_sql text, p_expected text, p_name text)
returns void
language plpgsql
as $$
declare
  v_message text;
  v_code text;
begin
  begin
    execute p_sql;
    perform smoke.record(p_name, false, 'statement unexpectedly succeeded');
  exception when others then
    v_message := sqlerrm;
    -- app_error messages are JSON; PostgreSQL errors are not. Parse defensively.
    begin
      v_code := v_message::jsonb ->> 'code';
    exception when others then
      v_code := null;
    end;

    if starts_with(p_expected, 'PG:') then
      perform smoke.record(
        p_name,
        v_message like '%' || substring(p_expected from 4) || '%',
        v_message
      );
    else
      perform smoke.record(
        p_name,
        coalesce(v_code, '') = p_expected,
        v_message
      );
    end if;
  end;
end;
$$;

grant execute on all functions in schema smoke to authenticated, service_role;
