-- Ön muhasebe 2. tur + abonelik paketleri (yalnızca EKLEMELİ).
-- Rollback: supabase/rollback/finance_round2_rollback.sql
-- anon rolüne hiçbir yeni tablo/fonksiyon yetkisi verilmez; tüm yeni firma tabloları tenant RLS + paket bayrağı ile korunur.

-- 1) Hareketlere cari, belge ve çek bağlantısı ---------------------------------
alter table public.financial_transactions
  add column if not exists party_id uuid,
  add column if not exists document_type text,
  add column if not exists document_no text,
  add column if not exists cheque_id uuid;
create index if not exists financial_transactions_tenant_party_idx on public.financial_transactions (tenant_id, party_id);

-- 2) Firma ayarları: dönem kapama ve makbuz öneki ---------------------------------
alter table public.tenant_settings
  add column if not exists finance_locked_until date,
  add column if not exists finance_receipt_prefix text not null default 'MKB';

-- 3) Cariler (tedarikçi / usta-taşeron / diğer) ---------------------------------
create table if not exists public.finance_parties (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null default '',
  kind text not null default 'supplier' check (kind in ('supplier','subcontractor','other')),
  phone text not null default '',
  email text not null default '',
  tax_office text not null default '',
  tax_no text not null default '',
  iban text not null default '',
  address text not null default '',
  note text not null default '',
  opening_balance numeric not null default 0,
  is_archived boolean not null default false,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_parties_tenant_idx on public.finance_parties (tenant_id);

-- 4) Alış / borç kayıtları (veresiye alış faturası, irsaliye) ---------------------
create table if not exists public.finance_bills (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  party_id uuid,
  bill_date date not null,
  due_date date,
  amount numeric not null check (amount > 0),
  document_type text not null default '',
  document_no text not null default '',
  category text not null default '',
  quote_id uuid,
  quote_code text,
  description text not null default '',
  vat_rate numeric check (vat_rate is null or (vat_rate >= 0 and vat_rate <= 100)),
  attachment_path text,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_bills_tenant_idx on public.finance_bills (tenant_id, party_id);

-- 5) Çek / senet portföyü ------------------------------------------------------
create table if not exists public.finance_cheques (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind text not null default 'cek' check (kind in ('cek','senet')),
  direction text not null default 'in' check (direction in ('in','out')),
  serial_no text not null default '',
  bank_name text not null default '',
  drawer_name text not null default '',
  party_id uuid,
  customer_id uuid,
  customer_name text not null default '',
  quote_id uuid,
  quote_code text,
  amount numeric not null check (amount > 0),
  issue_date date,
  due_date date not null,
  status text not null default 'portfolio' check (status in ('portfolio','collected','endorsed','paid','bounced','returned','cancelled')),
  entry_id uuid,
  settle_entry_id uuid,
  endorsed_party_id uuid,
  note text not null default '',
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_cheques_tenant_idx on public.finance_cheques (tenant_id, due_date);

-- 6) Gün sonu kasa sayımı -------------------------------------------------------
create table if not exists public.finance_cash_counts (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  count_date date not null,
  account_id uuid,
  expected numeric not null default 0,
  counted numeric not null default 0,
  difference numeric not null default 0,
  breakdown jsonb not null default '{}'::jsonb,
  note text not null default '',
  adjustment_entry_id uuid,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_cash_counts_tenant_idx on public.finance_cash_counts (tenant_id, count_date);

do $$
declare t text;
begin
  foreach t in array array['finance_parties','finance_bills','finance_cheques','finance_cash_counts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public', t);
    execute format('revoke all on table public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', 'tenant_rw_' || t, t);
    execute format('create policy %I on public.%I for all to authenticated using (tenant_id = (select public.current_tenant_id())) with check (tenant_id = (select public.current_tenant_id()))', 'tenant_rw_' || t, t);
    execute format('drop policy if exists %I on public.%I', 'finance_feature_' || t, t);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (public.tenant_finance_enabled(tenant_id)) with check (public.tenant_finance_enabled(tenant_id))', 'finance_feature_' || t, t);
    execute format('drop trigger if exists marhlab_skip_stale_update on public.%I', t);
    execute format('create trigger marhlab_skip_stale_update before update on public.%I for each row execute function public.marhlab_skip_stale_update()', t);
  end loop;
end $$;

-- 7) Abonelik paketleri (yalnız yönetici / service_role) ---------------------------
create table if not exists public.plan_packages (
  id text primary key check (id ~ '^[a-z0-9_-]{2,30}$'),
  name text not null,
  description text not null default '',
  price_label text,
  monthly_price numeric check (monthly_price is null or monthly_price >= 0),
  yearly_price numeric check (yearly_price is null or yearly_price >= 0),
  currency text not null default 'TRY',
  features jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  is_custom boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.plan_packages enable row level security;
revoke all on table public.plan_packages from anon, public, authenticated;
grant select, insert, update, delete on table public.plan_packages to service_role;

insert into public.plan_packages (id, name, description, features, sort_order, is_custom) values
  ('baslangic', 'Başlangıç', 'Tek kişilik atölyeler için teklif ve müşteri takibi.',
   '{"quotes":true,"customers":true,"pdf_share":true,"cut_list":false,"branding":false,"data_export":false,"finance":false,"priority_support":false}', 10, false),
  ('standart', 'Standart', 'Üretim ve montaj yapan firmalar için kesim listesi, marka ve dışa aktarım.',
   '{"quotes":true,"customers":true,"pdf_share":true,"cut_list":true,"branding":true,"data_export":true,"finance":false,"priority_support":false}', 20, false),
  ('pro', 'Pro', 'Tüm özellikler: ön muhasebe (kasa/banka, tahsilat, çek-senet, cariler, raporlar) dahil.',
   '{"quotes":true,"customers":true,"pdf_share":true,"cut_list":true,"branding":true,"data_export":true,"finance":true,"priority_support":true}', 30, false),
  ('kurumsal', 'Kurumsal', 'Pro + firmaya özel kurulum ve geliştirme. Fiyat görüşmeyle belirlenir.',
   '{"quotes":true,"customers":true,"pdf_share":true,"cut_list":true,"branding":true,"data_export":true,"finance":true,"priority_support":true}', 40, true)
on conflict (id) do nothing;

-- 8) Firma özellikleri: paket + yönetici istisnası ----------------------------------
alter table public.tenant_features
  add column if not exists plan_id text,
  add column if not exists finance_override boolean,
  add column if not exists features jsonb not null default '{}'::jsonb;

-- KON-DES METAL: Pro, tüm özellikler açık. Bitiş tarihi (tenants.expires_at) DEĞİŞTİRİLMEZ.
update public.tenant_features f
   set plan_id = 'pro', finance_override = null, finance_enabled = true,
       features = (select features from public.plan_packages where id = 'pro'), updated_at = now()
  from public.tenants t
 where t.id = f.tenant_id and t.username = 'kondes_metal';
update public.tenants set plan = 'Pro' where username = 'kondes_metal';
