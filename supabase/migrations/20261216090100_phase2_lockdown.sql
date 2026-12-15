-- MARH-LAB · Phase 2: LOCKDOWN (the cutover step; this one removes anonymous access)
--
-- Run ONLY when all of the following are true (see RUNBOOK.md, "Geçiş sırası"):
--   1. phase1 is applied,
--   2. the new client (feat/secure-auth-rls) is deployed and every device has reloaded it,
--   3. every active firm has a login (tenants.auth_user_id is not null), and the
--      firm has signed in successfully with the new password at least once,
--   4. the hardened admin-audit-log edge function is deployed (admin uses it for tenants).
--
-- Pre-check (must return 0 rows before you run this):
--   select username from public.tenants where coalesce(is_active, true) and auth_user_id is null;
--
-- Rollback: supabase/rollback/phase2_rollback.sql (restores the old open policies/grants).

begin;

-- 1) Remove the "everyone can do everything" policies.
drop policy if exists public_all_tenants on public.tenants;
drop policy if exists public_all_tenant_settings on public.tenant_settings;
drop policy if exists public_all_customers on public.customers;
drop policy if exists public_all_quotes on public.quotes;
drop policy if exists public_all_financial_transactions on public.financial_transactions;

-- 2) Anonymous role: no table access at all (edge functions use the service role).
revoke all on table
  public.tenants,
  public.tenant_settings,
  public.customers,
  public.quotes,
  public.financial_transactions,
  public.financial_transaction_tombstones,
  public.audit_logs,
  public.site_visits,
  public.admin_session_control
from anon;

-- Audit / analytics tables are service-role only.
revoke all on table public.audit_logs, public.site_visits, public.admin_session_control from authenticated;

-- 3) Signed-in firms: only CRUD on their own rows (RLS from phase 1 scopes them).
revoke truncate, references, trigger on table
  public.tenant_settings,
  public.customers,
  public.quotes,
  public.financial_transactions,
  public.financial_transaction_tombstones
from authenticated;

grant select, insert, update, delete on table
  public.tenant_settings,
  public.customers,
  public.quotes,
  public.financial_transactions,
  public.financial_transaction_tombstones
to authenticated;

-- tenants: read own row WITHOUT the password column; edit only contact fields.
revoke all on table public.tenants from authenticated;
grant select (id, username, company_name, owner_name, phone, city, plan, expires_at, is_active, created_at, auth_user_id)
  on public.tenants to authenticated;
grant update (company_name, owner_name, phone, city) on public.tenants to authenticated;

-- 4) Future tables in public are not exposed to anon by default.
alter default privileges in schema public revoke all on tables from anon;

commit;
