-- Rollback for 20261217123754_finance_round2.sql
-- Önce: yeni tablolardaki veriler gerekiyorsa admin firma yedeği / JSON yedek alın.
-- KON-DES planı eski metne döner; bitiş tarihine dokunulmaz.
begin;
update public.tenants set plan = 'Enterprise (12 Ay)' where username = 'kondes_metal';
alter table public.tenant_features
  drop column if exists plan_id,
  drop column if exists finance_override,
  drop column if exists features;
drop table if exists public.plan_packages;
drop table if exists public.finance_cash_counts;
drop table if exists public.finance_cheques;
drop table if exists public.finance_bills;
drop table if exists public.finance_parties;
alter table public.tenant_settings
  drop column if exists finance_locked_until,
  drop column if exists finance_receipt_prefix;
drop index if exists public.financial_transactions_tenant_party_idx;
alter table public.financial_transactions
  drop column if exists party_id,
  drop column if exists document_type,
  drop column if exists document_no,
  drop column if exists cheque_id;
delete from supabase_migrations.schema_migrations where version = '20261217123754';
commit;
