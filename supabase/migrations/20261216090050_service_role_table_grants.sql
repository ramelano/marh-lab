-- MARH-LAB · service_role table grants (between Phase 1 and Phase 2)
--
-- The admin-audit-log edge function uses the service role to manage firms
-- (tenants_list, tenants_upsert, tenant_set_password) and to read a firm's data
-- in admin support mode (tenant_snapshot). These tables were created without
-- SELECT/INSERT/UPDATE/DELETE for service_role, so those actions failed with
-- 42501 (audit_permission_denied). anon/authenticated grants are not changed.
-- Applied to production on 16 Dec 2026 as migration "service_role_table_grants".
-- Rollback: supabase/rollback/service_role_table_grants_rollback.sql

grant select, insert, update, delete on public.tenants, public.tenant_settings, public.customers, public.quotes, public.financial_transactions, public.financial_transaction_tombstones to service_role;
