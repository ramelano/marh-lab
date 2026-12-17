-- Rollback for 20261217090000_sales_security_legal.sql
-- Removes everything that migration added. Existing tables/policies/grants were not touched by it.
-- WARNING: drops the data in the new tables (payments, demo requests, login history, consents,
-- announcements, legal settings). Export them first if needed.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'marhlab-kvkk-retention';
  end if;
end $$;
-- (pg_cron itself is left installed; drop it manually with "drop extension pg_cron;" if wanted.)

begin;
drop function if exists public.marhlab_kvkk_retention();
drop function if exists public.marhlab_revoke_user_sessions(uuid);
drop table if exists public.app_legal_settings;
drop table if exists public.tenant_consents;
drop table if exists public.tenant_login_events;
drop table if exists public.announcement_dismissals;
drop table if exists public.announcement_targets;
drop table if exists public.announcements;
drop table if exists public.demo_requests;
drop table if exists public.tenant_payments;
drop table if exists public.tenant_subscriptions;
alter table public.tenant_settings drop constraint if exists tenant_settings_accent_preset_check;
alter table public.tenant_settings drop constraint if exists tenant_settings_brand_color_check;
alter table public.tenant_settings drop column if exists accent_preset;
alter table public.tenant_settings drop column if exists brand_color;
commit;
