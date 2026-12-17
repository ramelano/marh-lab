-- Ön muhasebe (finance pro): additive migration.
-- Rollback: supabase/rollback/finance_pro_rollback.sql
-- * Mevcut tablolardan hiçbir sütun/satır silinmez; yalnızca yeni sütun, tablo, politika ve bucket eklenir.
-- * anon rolüne hiçbir tablo, fonksiyon veya Storage yetkisi verilmez.
-- * Muhasebe modülü firma bazında açılıp kapatılabilir (tenant_features.finance_enabled).
--   Kapalıyken veriler SİLİNMEZ, yalnızca gizlenir (RESTRICTIVE politika); açılınca geri gelir.

-- 1) Firma özellik bayrakları -------------------------------------------------
create table if not exists public.tenant_features (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  finance_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.tenant_features enable row level security;
revoke all on table public.tenant_features from anon, public;
revoke all on table public.tenant_features from authenticated;
grant select on table public.tenant_features to authenticated;
grant select, insert, update, delete on table public.tenant_features to service_role;
drop policy if exists tenant_features_select_own on public.tenant_features;
create policy tenant_features_select_own on public.tenant_features
  for select to authenticated
  using (tenant_id = (select public.current_tenant_id()));

-- Mevcut tüm firmalar (KON-DES dahil) açık başlar.
insert into public.tenant_features (tenant_id, finance_enabled)
select id, true from public.tenants
on conflict (tenant_id) do nothing;

-- Satırı olmayan firma geriye dönük uyum için "açık" sayılır.
create or replace function public.tenant_finance_enabled(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select f.finance_enabled from public.tenant_features f where f.tenant_id = p_tenant), true)
$$;
revoke all on function public.tenant_finance_enabled(uuid) from public, anon;
grant execute on function public.tenant_finance_enabled(uuid) to authenticated, service_role;

-- 2) Ayarlar: KDV takibi (varsayılan kapalı, tutarlar KDV dahil) -----------------
alter table public.tenant_settings add column if not exists finance_vat_enabled boolean not null default false;
alter table public.tenant_settings add column if not exists finance_default_vat_rate numeric(5,2) not null default 20;

-- 3) Mali hareketler: yeni alanlar (eski satırlar için NULL = "belirtilmemiş") ----
alter table public.financial_transactions add column if not exists payment_method text;
alter table public.financial_transactions add column if not exists category text;
alter table public.financial_transactions add column if not exists quote_id uuid;
alter table public.financial_transactions add column if not exists account_id uuid;
alter table public.financial_transactions add column if not exists vat_rate numeric(5,2);
alter table public.financial_transactions add column if not exists installment_id uuid;
alter table public.financial_transactions add column if not exists attachment_path text;
alter table public.financial_transactions add column if not exists recurring_id uuid;
do $$ begin
  alter table public.financial_transactions add constraint financial_transactions_vat_rate_check check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 100));
exception when duplicate_object then null; end $$;
create index if not exists financial_transactions_tenant_quote_idx on public.financial_transactions (tenant_id, quote_id);
create index if not exists financial_transactions_tenant_account_idx on public.financial_transactions (tenant_id, account_id);

-- 4) Yeni tablolar ---------------------------------------------------------------
create table if not exists public.finance_accounts (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null default '',
  account_type text not null default 'cash' check (account_type in ('cash','bank','card','other')),
  opening_balance numeric not null default 0,
  sort_order integer not null default 0,
  is_archived boolean not null default false,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.finance_transfers (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  from_account_id uuid not null,
  to_account_id uuid not null,
  amount numeric not null check (amount > 0),
  transfer_date date not null,
  description text not null default '',
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.finance_installments (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  quote_id uuid,
  quote_code text,
  customer_id uuid,
  customer_name text not null default '',
  direction text not null default 'in' check (direction in ('in','out')),
  amount numeric not null check (amount > 0),
  due_date date not null,
  description text not null default '',
  status text not null default 'open' check (status in ('open','paid','cancelled')),
  paid_entry_id uuid,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.finance_recurring (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null default '',
  category text not null default '',
  amount numeric not null check (amount > 0),
  account_id uuid,
  payment_method text,
  day_of_month integer not null default 1 check (day_of_month between 1 and 28),
  start_period text not null check (start_period ~ '^[0-9]{4}-[0-9]{2}$'),
  is_active boolean not null default true,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists finance_accounts_tenant_idx on public.finance_accounts (tenant_id);
create index if not exists finance_transfers_tenant_date_idx on public.finance_transfers (tenant_id, transfer_date desc);
create index if not exists finance_installments_tenant_due_idx on public.finance_installments (tenant_id, due_date);
create index if not exists finance_recurring_tenant_idx on public.finance_recurring (tenant_id);

do $$
declare t text;
begin
  foreach t in array array['finance_accounts','finance_transfers','finance_installments','finance_recurring'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public', t);
    execute format('revoke all on table public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', 'tenant_rw_' || t, t);
    execute format('create policy %I on public.%I for all to authenticated using (tenant_id = (select public.current_tenant_id())) with check (tenant_id = (select public.current_tenant_id()))', 'tenant_rw_' || t, t);
    execute format('drop trigger if exists marhlab_skip_stale_update on public.%I', t);
    execute format('create trigger marhlab_skip_stale_update before update on public.%I for each row execute function public.marhlab_skip_stale_update()', t);
  end loop;
end $$;

-- 5) Paket bayrağı: tüm muhasebe tablolarında RESTRICTIVE politika ----------------
do $$
declare t text;
begin
  foreach t in array array['financial_transactions','financial_transaction_tombstones','finance_accounts','finance_transfers','finance_installments','finance_recurring'] loop
    execute format('drop policy if exists %I on public.%I', 'finance_feature_' || t, t);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (public.tenant_finance_enabled(tenant_id)) with check (public.tenant_finance_enabled(tenant_id))', 'finance_feature_' || t, t);
  end loop;
end $$;

-- 6) Fiş / fatura fotoğrafları: ÖZEL (public olmayan) bucket ----------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance-receipts', 'finance-receipts', false, 2097152, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists finance_receipts_select_own on storage.objects;
drop policy if exists finance_receipts_insert_own on storage.objects;
drop policy if exists finance_receipts_update_own on storage.objects;
drop policy if exists finance_receipts_delete_own on storage.objects;
create policy finance_receipts_select_own on storage.objects for select to authenticated
  using (bucket_id = 'finance-receipts' and (storage.foldername(name))[1] = ((select public.current_tenant_id()))::text and public.tenant_finance_enabled((select public.current_tenant_id())));
create policy finance_receipts_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'finance-receipts' and (storage.foldername(name))[1] = ((select public.current_tenant_id()))::text and public.tenant_finance_enabled((select public.current_tenant_id())));
create policy finance_receipts_update_own on storage.objects for update to authenticated
  using (bucket_id = 'finance-receipts' and (storage.foldername(name))[1] = ((select public.current_tenant_id()))::text and public.tenant_finance_enabled((select public.current_tenant_id())))
  with check (bucket_id = 'finance-receipts' and (storage.foldername(name))[1] = ((select public.current_tenant_id()))::text and public.tenant_finance_enabled((select public.current_tenant_id())));
create policy finance_receipts_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'finance-receipts' and (storage.foldername(name))[1] = ((select public.current_tenant_id()))::text and public.tenant_finance_enabled((select public.current_tenant_id())));
