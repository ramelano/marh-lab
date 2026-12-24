-- Replace the legal contact email default and the stored value.
-- The original migration 20261217090000_sales_security_legal.sql is left unchanged (already applied).
alter table public.app_legal_settings
  alter column contact_email set default 'durmazdurmaz982@gmail.com';

update public.app_legal_settings
  set contact_email = 'durmazdurmaz982@gmail.com',
      updated_at = now()
  where id = true;
