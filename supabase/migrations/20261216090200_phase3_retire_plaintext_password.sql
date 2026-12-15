-- MARH-LAB · Phase 3: retire the plaintext password column
--
-- Run after phase 2 has been live for a few days without problems.
-- Pre-check (must return 0 rows):
--   select username from public.tenants where coalesce(is_active, true) and auth_user_id is null;
--
-- Take a backup first (Dashboard → Database → Backups, or):
--   create table private.tenants_password_backup as select id, username, password, now() as saved_at from public.tenants;
--   (delete that table once you are confident; it contains plaintext passwords.)

begin;

alter table public.tenants alter column password drop not null;
update public.tenants set password = null where auth_user_id is not null;

comment on column public.tenants.password is
  'DEPRECATED: logins use Supabase Auth (tenants.auth_user_id). Always NULL; to be dropped.';

commit;

-- Final step, later (irreversible without the backup above):
--   alter table public.tenants drop column password;
