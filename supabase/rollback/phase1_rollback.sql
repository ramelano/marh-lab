-- Undo phase 1 (only if phase 2 is NOT applied). Keeps data; removes the added objects.
begin;

drop policy if exists firm_logos_select_own on storage.objects;
drop policy if exists firm_logos_insert_own on storage.objects;
drop policy if exists firm_logos_update_own on storage.objects;
drop policy if exists firm_logos_delete_own on storage.objects;

drop policy if exists tenant_select_own on public.tenants;
drop policy if exists tenant_update_own on public.tenants;
drop policy if exists tenant_rw_tenant_settings on public.tenant_settings;
drop policy if exists tenant_rw_customers on public.customers;
drop policy if exists tenant_rw_quotes on public.quotes;
drop policy if exists tenant_rw_financial_transactions on public.financial_transactions;
drop policy if exists tenant_rw_financial_transaction_tombstones on public.financial_transaction_tombstones;

drop trigger if exists marhlab_skip_stale_update on public.quotes;
drop trigger if exists marhlab_skip_stale_update on public.customers;
drop trigger if exists marhlab_skip_stale_update on public.financial_transactions;
drop trigger if exists marhlab_skip_stale_update on public.tenant_settings;
drop function if exists public.marhlab_skip_stale_update();

drop function if exists public.marhlab_rate_limit_hit(text, integer, integer);
drop table if exists private.rate_limits;

drop function if exists public.current_tenant_id();

-- Columns are kept on purpose (dropping them loses data and the old client ignores them):
--   public.tenants.auth_user_id, public.customers.updated_at
-- Auth users created for firms can be removed in Dashboard → Authentication if needed.

commit;
