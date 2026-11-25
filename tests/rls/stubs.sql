-- Minimal Supabase stand-ins for local PostgreSQL tests (roles, auth.uid/role, storage). Test-only.
create schema auth; create schema storage;
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create table auth.users(id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text,
  email text, encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif((nullif(current_setting('request.jwt.claims', true), '')::json)->>'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select coalesce((nullif(current_setting('request.jwt.claims', true), '')::json)->>'role', 'anon') $$;
create table storage.buckets(id text primary key, name text, public boolean default false);
create table storage.objects(id bigint generated always as identity primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
