-- Cam siparişi, camcı m² fiyat listesi, camcı ödemeleri ve atölye ayarları.
-- Yalnızca EKLEMELİ. Mevcut migration dosyaları değiştirilmez.
-- anon rolüne tablo yetkisi verilmez; tüm yeni tablolar tenant RLS ile korunur.

-- 1) Atölye / fiyatlandırma ayarları (firma başına tek satır) -----------------
create table if not exists public.workshop_settings (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Camcı m² alış fiyat listesi ---------------------------------------------
create table if not exists public.glass_supplier_prices (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  spec_key text not null default '',
  label text not null default '',
  glass_color text not null default '',
  glass_feature text not null default '',
  price_per_m2 numeric not null default 0 check (price_per_m2 >= 0),
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists glass_supplier_prices_tenant_idx on public.glass_supplier_prices (tenant_id);

-- 3) Cam siparişleri ---------------------------------------------------------
create table if not exists public.glass_orders (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  order_code text not null default '',
  job_name text not null default '',
  customer_id uuid,
  customer_name text not null default '',
  customer_phone text not null default '',
  customer_address text not null default '',
  project_title text not null default '',
  quote_id text,
  quote_code text,
  delivery_date date,
  order_status text not null default 'draft' check (order_status in ('draft', 'ordered', 'received')),
  unit_price_override numeric check (unit_price_override is null or unit_price_override >= 0),
  vat_enabled boolean not null default false,
  vat_rate numeric not null default 20 check (vat_rate >= 0 and vat_rate <= 100),
  sale_price numeric not null default 0 check (sale_price >= 0),
  lines jsonb not null default '[]'::jsonb,
  notes text not null default '',
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists glass_orders_tenant_idx on public.glass_orders (tenant_id, order_code);
create index if not exists glass_orders_tenant_status_idx on public.glass_orders (tenant_id, order_status);

-- 4) Camcı ödemeleri ---------------------------------------------------------
create table if not exists public.glass_order_payments (
  id uuid primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  order_id uuid not null,
  amount numeric not null check (amount > 0),
  paid_at date not null,
  method text not null default '',
  note text not null default '',
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists glass_order_payments_tenant_idx on public.glass_order_payments (tenant_id, order_id);

do $$
declare t text;
begin
  foreach t in array array['workshop_settings', 'glass_supplier_prices', 'glass_orders', 'glass_order_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public', t);
    execute format('revoke all on table public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', 'tenant_rw_' || t, t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (tenant_id = (select public.current_tenant_id())) with check (tenant_id = (select public.current_tenant_id()))',
      'tenant_rw_' || t,
      t
    );
  end loop;
end $$;
