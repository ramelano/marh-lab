-- MARH-LAB Admin denetim günlüğü.
-- IP adresi yalnızca güvenilir server/edge katmanı varsa doldurulmalıdır;
-- istemci uygulaması sahte IP üretmez.
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null default gen_random_uuid(),
  actor text null,
  tenant_id uuid null references public.tenants(id) on delete set null,
  action text not null check (action in ('create','update','delete','remove','login','logout','sync','export')),
  module text null,
  record_id text null,
  ip_address inet null,
  user_agent text null,
  device_type text null,
  source text null,
  details text null,
  before_data jsonb null,
  after_data jsonb null,
  created_at timestamptz not null default now()
);
alter table public.audit_logs add column if not exists idempotency_key uuid;
update public.audit_logs set idempotency_key = gen_random_uuid() where idempotency_key is null;
alter table public.audit_logs alter column idempotency_key set not null;
create unique index if not exists audit_logs_idempotency_key_uidx on public.audit_logs (idempotency_key);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor);
create index if not exists audit_logs_action_idx on public.audit_logs (action);
create index if not exists audit_logs_tenant_idx on public.audit_logs (tenant_id);

-- Özel marhlab-admin oturumu Supabase Auth JWT üretmez. İstemci anon anahtarıyla
-- audit tablosuna doğrudan erişemez; okuma/yazma Edge Function service-role üzerinden yapılır.
alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from anon, authenticated;
grant select, insert, update on public.audit_logs to service_role;

-- KVKK odaklı, düşük ayrıntılı ana ekran trafiği. Ham IP ve user-agent saklanmaz.
-- visitor_hash, Edge Function tarafından günlük gizli anahtar ile HMAC-SHA256 üretilir;
-- böylece oturumlar günler arasında ilişkilendirilemez. Aynı anonim oturum + gün + yol
-- tekrar gönderilirse unique kısıtı yinelenen sayımı önler.
create table if not exists public.site_visits (
  id uuid primary key default gen_random_uuid(),
  visit_date date not null,
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{64}$'),
  page_path text not null check (char_length(page_path) between 1 and 180),
  device_type text not null check (device_type in ('Mobil','Masaüstü','Tablet')),
  location_country text null check (location_country is null or location_country ~ '^[A-Z0-9-]{2,3}$'),
  location_city text null check (location_city is null or char_length(location_city) <= 120),
  created_at timestamptz not null default now(),
  constraint site_visits_daily_session_path_uidx unique (visit_date, visitor_hash, page_path)
);
create index if not exists site_visits_date_idx on public.site_visits (visit_date desc);
create index if not exists site_visits_country_date_idx on public.site_visits (location_country, visit_date desc);
create index if not exists site_visits_city_date_idx on public.site_visits (location_city, visit_date desc);

-- Site ziyaretleri anon key ile doğrudan okunamaz/yazılamaz; yalnız Edge Function service role kullanır.
alter table public.site_visits enable row level security;
revoke all on table public.site_visits from anon, authenticated;
grant select, insert on table public.site_visits to service_role;

-- Permit the authenticated Edge Function (service_role only) to delete audits.
grant delete on table public.audit_logs to service_role;

-- A monotonically increasing epoch provides server-side global admin-session revocation.
create table if not exists public.admin_session_control (
  id boolean primary key default true check (id = true),
  epoch bigint not null default 1,
  updated_at timestamptz not null default now()
);
insert into public.admin_session_control (id, epoch) values (true, 1)
on conflict (id) do nothing;
alter table public.admin_session_control enable row level security;
revoke all on table public.admin_session_control from anon, authenticated;
grant select, update on table public.admin_session_control to service_role;
