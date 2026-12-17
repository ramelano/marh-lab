-- Rollback for 20261217110730_finance_pro.sql
-- Önce: yeni tablolardaki veriler gerekiyorsa yedek alın (admin firma yedeği veya JSON yedek).
-- Eski istemci (pre-finance-20261217) yeni sütunları kullanmaz; bu dosya şemayı migration öncesine döndürür.
begin;
drop policy if exists finance_receipts_select_own on storage.objects;
drop policy if exists finance_receipts_insert_own on storage.objects;
drop policy if exists finance_receipts_update_own on storage.objects;
drop policy if exists finance_receipts_delete_own on storage.objects;
-- 'finance-receipts' bucket'ı SQL ile silinemez (storage.protect_delete). Gerekirse Supabase panelinden
-- Storage > finance-receipts > Empty bucket + Delete bucket ile ya da Storage API (emptyBucket/deleteBucket) ile kaldırın.
-- Politikalar kaldırıldığı için bucket kalsa bile hiçbir istemci (anon/authenticated) erişemez.

drop policy if exists finance_feature_financial_transactions on public.financial_transactions;
drop policy if exists finance_feature_financial_transaction_tombstones on public.financial_transaction_tombstones;

drop table if exists public.finance_recurring;
drop table if exists public.finance_installments;
drop table if exists public.finance_transfers;
drop table if exists public.finance_accounts;

drop index if exists public.financial_transactions_tenant_quote_idx;
drop index if exists public.financial_transactions_tenant_account_idx;
alter table public.financial_transactions drop constraint if exists financial_transactions_vat_rate_check;
alter table public.financial_transactions
  drop column if exists payment_method,
  drop column if exists category,
  drop column if exists quote_id,
  drop column if exists account_id,
  drop column if exists vat_rate,
  drop column if exists installment_id,
  drop column if exists attachment_path,
  drop column if exists recurring_id;

alter table public.tenant_settings
  drop column if exists finance_vat_enabled,
  drop column if exists finance_default_vat_rate;

drop function if exists public.tenant_finance_enabled(uuid);
drop table if exists public.tenant_features;
delete from supabase_migrations.schema_migrations where version = '20261217110730';
commit;
