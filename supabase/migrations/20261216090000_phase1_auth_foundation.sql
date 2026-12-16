-- MARH-LAB · Phase 1: auth foundation (ADDITIVE, safe while the current anon client is live)
--
-- Nothing here removes access. The existing public_all_* policies stay in place,
-- so the live app keeps working exactly as before. This migration only adds:
--   * tenants.auth_user_id  (link a firm to one Supabase Auth user)
--   * customers.updated_at  (needed for updated_at conflict checks)
--   * public.current_tenant_id()  (tenant of the signed-in user, used by RLS)
--   * tenant-scoped RLS policies for the "authenticated" role
--   * a stale-write guard trigger (an update with an OLDER updated_at is skipped)
--   * a rate-limit helper used by the admin-audit-log edge function
--   * storage policies so a signed-in firm can upload its own logo
--
-- Re-runnable: every statement is guarded with IF NOT EXISTS / OR REPLACE / DROP IF EXISTS.
-- Rollback: supabase/rollback/phase1_rollback.sql

begin;

-- 1) Firm ↔ Auth user link -------------------------------------------------
alter table public.tenants
  add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

comment on column public.tenants.auth_user_id is
  'Supabase Auth user of this firm (one user per firm; login email = <username>@<TENANT_EMAIL_DOMAIN>). Set by the admin edge function.';

-- 2) customers.updated_at ------------------------------------------------------
alter table public.customers
  add column if not exists updated_at timestamptz not null default now();

-- 3) Tenant of the current user ----------------------------------------------
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select t.id
  from public.tenants t
  where t.auth_user_id = auth.uid()
    and coalesce(t.is_active, true)
  limit 1
$$;

revoke all on function public.current_tenant_id() from public, anon;
grant execute on function public.current_tenant_id() to authenticated, service_role;

-- 4) Stale-write guard -----------------------------------------------------------
-- An UPDATE whose updated_at is strictly older than the stored row is skipped
-- (last edit wins). Equal or newer values pass, and rows written without an
-- updated_at keep the stored value, so the current client is unaffected.
create or replace function public.marhlab_skip_stale_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.updated_at is not null and old.updated_at is not null and new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end
$$;

drop trigger if exists marhlab_skip_stale_update on public.quotes;
create trigger marhlab_skip_stale_update before update on public.quotes
  for each row execute function public.marhlab_skip_stale_update();

drop trigger if exists marhlab_skip_stale_update on public.customers;
create trigger marhlab_skip_stale_update before update on public.customers
  for each row execute function public.marhlab_skip_stale_update();

drop trigger if exists marhlab_skip_stale_update on public.financial_transactions;
create trigger marhlab_skip_stale_update before update on public.financial_transactions
  for each row execute function public.marhlab_skip_stale_update();

drop trigger if exists marhlab_skip_stale_update on public.tenant_settings;
create trigger marhlab_skip_stale_update before update on public.tenant_settings
  for each row execute function public.marhlab_skip_stale_update();

-- 5) Tenant-scoped policies for signed-in firms --------------------------------
-- (select ...) wrapper lets Postgres evaluate the function once per statement.
drop policy if exists tenant_select_own on public.tenants;
create policy tenant_select_own on public.tenants
  for select to authenticated
  using (id = (select public.current_tenant_id()));

drop policy if exists tenant_update_own on public.tenants;
create policy tenant_update_own on public.tenants
  for update to authenticated
  using (id = (select public.current_tenant_id()))
  with check (id = (select public.current_tenant_id()));

drop policy if exists tenant_rw_tenant_settings on public.tenant_settings;
create policy tenant_rw_tenant_settings on public.tenant_settings
  for all to authenticated
  using (tenant_id = (select public.current_tenant_id()))
  with check (tenant_id = (select public.current_tenant_id()));

drop policy if exists tenant_rw_customers on public.customers;
create policy tenant_rw_customers on public.customers
  for all to authenticated
  using (tenant_id = (select public.current_tenant_id()))
  with check (tenant_id = (select public.current_tenant_id()));

drop policy if exists tenant_rw_quotes on public.quotes;
create policy tenant_rw_quotes on public.quotes
  for all to authenticated
  using (tenant_id = (select public.current_tenant_id()))
  with check (tenant_id = (select public.current_tenant_id()));

drop policy if exists tenant_rw_financial_transactions on public.financial_transactions;
create policy tenant_rw_financial_transactions on public.financial_transactions
  for all to authenticated
  using (tenant_id = (select public.current_tenant_id()))
  with check (tenant_id = (select public.current_tenant_id()));

-- The tombstone table currently has RLS enabled and NO policy (every write fails
-- with 42501). Signed-in firms can now write their own tombstones.
drop policy if exists tenant_rw_financial_transaction_tombstones on public.financial_transaction_tombstones;
create policy tenant_rw_financial_transaction_tombstones on public.financial_transaction_tombstones
  for all to authenticated
  using (tenant_id = (select public.current_tenant_id()))
  with check (tenant_id = (select public.current_tenant_id()));

-- 6) Rate limiting helper (service role only) -----------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.rate_limits (
  bucket text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

create or replace function public.marhlab_rate_limit_hit(p_bucket text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = private, pg_temp
as $$
declare
  v_hits integer;
begin
  insert into private.rate_limits as r (bucket, window_start, hits)
  values (left(p_bucket, 200), now(), 1)
  on conflict (bucket) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  -- Occasional cleanup of old buckets.
  if random() < 0.02 then
    delete from private.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_max;
end
$$;

revoke all on function public.marhlab_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.marhlab_rate_limit_hit(text, integer, integer) to service_role;

-- 7) Logo uploads: a signed-in firm may write only under "<tenant_id>/" -------
drop policy if exists firm_logos_select_own on storage.objects;
create policy firm_logos_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'firm-logos' and (storage.foldername(name))[1] = (select public.current_tenant_id())::text);

drop policy if exists firm_logos_insert_own on storage.objects;
create policy firm_logos_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'firm-logos' and (storage.foldername(name))[1] = (select public.current_tenant_id())::text);

drop policy if exists firm_logos_update_own on storage.objects;
create policy firm_logos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'firm-logos' and (storage.foldername(name))[1] = (select public.current_tenant_id())::text)
  with check (bucket_id = 'firm-logos' and (storage.foldername(name))[1] = (select public.current_tenant_id())::text);

drop policy if exists firm_logos_delete_own on storage.objects;
create policy firm_logos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'firm-logos' and (storage.foldername(name))[1] = (select public.current_tenant_id())::text);

commit;
