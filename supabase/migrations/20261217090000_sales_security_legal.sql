-- MARH-LAB · Sales, security and legal foundation (purely additive)
--
-- Adds: per-firm branding columns, subscriptions/payments, demo requests, announcements,
-- login history, terms/KVKK consents, editable legal identity, a service-role-only
-- session revoke helper and a KVKK retention job (pg_cron).
--
-- Safety:
--   * no existing column, policy or grant is changed or dropped;
--   * every new table has RLS on and NO grants for anon/authenticated: only the
--     admin-audit-log edge function (service role) reads/writes them;
--   * the two new tenant_settings columns are nullable, so the current frontend keeps working.
-- Rollback: supabase/rollback/sales_security_legal_rollback.sql

begin;

-- 1) Per-firm branding (synced by the member app through tenant_settings RLS; logo_url already exists)
alter table public.tenant_settings
  add column if not exists brand_color text,
  add column if not exists accent_preset text;
alter table public.tenant_settings drop constraint if exists tenant_settings_brand_color_check;
alter table public.tenant_settings add constraint tenant_settings_brand_color_check
  check (brand_color is null or brand_color = '' or brand_color ~* '^#[0-9a-f]{6}$');
alter table public.tenant_settings drop constraint if exists tenant_settings_accent_preset_check;
alter table public.tenant_settings add constraint tenant_settings_accent_preset_check
  check (accent_preset is null or accent_preset ~ '^[a-z0-9-]{1,40}$');

-- 2) Subscriptions and payments (admin only)
create table if not exists public.tenant_subscriptions (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  package text not null default '' check (char_length(package) <= 80),
  monthly_fee numeric(12,2) not null default 0 check (monthly_fee >= 0 and monthly_fee <= 1000000),
  currency text not null default 'TRY' check (currency ~ '^[A-Z]{3}$'),
  billing_day smallint not null default 1 check (billing_day between 1 and 28),
  note text not null default '' check (char_length(note) <= 500),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenant_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  period date not null,
  amount numeric(12,2) not null check (amount >= 0 and amount <= 1000000),
  due_date date not null,
  paid_at date,
  method text not null default '' check (char_length(method) <= 40),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tenant_payments_tenant_due_idx on public.tenant_payments (tenant_id, due_date desc);
create index if not exists tenant_payments_due_idx on public.tenant_payments (due_date) where paid_at is null;

-- 3) Demo requests from the landing page (written only by the edge function)
create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  phone text not null check (char_length(phone) between 7 and 30),
  company text not null check (char_length(company) between 2 and 160),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'new' check (status in ('new','contacted','converted','dropped')),
  kvkk_consent boolean not null default false,
  kvkk_version text,
  ip_hash text,
  user_agent text,
  tenant_id uuid references public.tenants(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists demo_requests_created_idx on public.demo_requests (created_at desc);

-- 4) Announcements
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  level text not null default 'info' check (level in ('info','success','warning')),
  target_all boolean not null default true,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.announcement_targets (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  primary key (announcement_id, tenant_id)
);
create table if not exists public.announcement_dismissals (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (announcement_id, tenant_id)
);

-- 5) Login history (IP, coarse location from platform headers, device). 180-day retention.
create table if not exists public.tenant_login_events (
  id bigint generated always as identity primary key,
  tenant_id uuid references public.tenants(id) on delete cascade,
  username text not null default '' check (char_length(username) <= 40),
  event text not null check (event in ('login_success','login_failed','session_resume','logout','sessions_revoked')),
  ip_address text,
  country text,
  city text,
  user_agent text,
  device text,
  browser text,
  os text,
  created_at timestamptz not null default now()
);
create index if not exists tenant_login_events_tenant_idx on public.tenant_login_events (tenant_id, created_at desc);
create index if not exists tenant_login_events_created_idx on public.tenant_login_events (created_at);

-- 6) Terms / KVKK acceptance per firm user and version
create table if not exists public.tenant_consents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  auth_user_id uuid,
  document text not null default 'terms' check (document in ('terms','kvkk')),
  version text not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  ip_address text,
  user_agent text,
  unique (tenant_id, document, version)
);

-- 7) Editable legal identity (singleton). Public pages read it through the edge function.
create table if not exists public.app_legal_settings (
  id boolean primary key default true check (id),
  service_name text not null default 'MARH-LAB Software' check (char_length(service_name) <= 120),
  controller_name text not null default '' check (char_length(controller_name) <= 200),
  contact_email text not null default 'rhakandurmaz@gmail.com' check (char_length(contact_email) <= 160),
  address text not null default '' check (char_length(address) <= 400),
  phone text not null default '' check (char_length(phone) <= 40),
  kep text not null default '' check (char_length(kep) <= 160),
  mersis text not null default '' check (char_length(mersis) <= 40),
  updated_at timestamptz not null default now()
);
insert into public.app_legal_settings (id) values (true) on conflict (id) do nothing;

-- RLS on, no anon/authenticated access, service role only.
do $$
declare t text;
begin
  foreach t in array array['tenant_subscriptions','tenant_payments','demo_requests','announcements','announcement_targets','announcement_dismissals','tenant_login_events','tenant_consents','app_legal_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated, public', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on sequence public.tenant_login_events_id_seq to service_role;
revoke all on sequence public.tenant_login_events_id_seq from anon, authenticated, public;

-- 8) Revoke all sessions / refresh tokens of one firm user (service role only).
create or replace function public.marhlab_revoke_user_sessions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare removed integer := 0;
begin
  if p_user_id is null then return 0; end if;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke all on function public.marhlab_revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.marhlab_revoke_user_sessions(uuid) to service_role;

-- 9) KVKK retention (also enforced opportunistically by the edge function).
create or replace function public.marhlab_kvkk_retention()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.tenant_login_events where created_at < now() - interval '180 days';
  update public.demo_requests set ip_hash = null, user_agent = null
    where created_at < now() - interval '180 days' and (ip_hash is not null or user_agent is not null);
  delete from public.demo_requests where created_at < now() - interval '365 days' and status in ('new','dropped');
end $$;
revoke all on function public.marhlab_kvkk_retention() from public, anon, authenticated;
grant execute on function public.marhlab_kvkk_retention() to service_role;

commit;

-- pg_cron (separate statement block: extension creation cannot fail the tables above)
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'marhlab-kvkk-retention';
select cron.schedule('marhlab-kvkk-retention', '17 0 * * *', 'select public.marhlab_kvkk_retention()');
