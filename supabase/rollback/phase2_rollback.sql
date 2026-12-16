-- Undo phase 2: restore the pre-lockdown open access (the old anon client works again).
-- Use only as an emergency measure; it re-opens all firm data to the public anon key.
begin;

grant select, insert, update, delete, truncate, references, trigger on table
  public.tenants, public.tenant_settings, public.customers, public.quotes,
  public.financial_transactions, public.financial_transaction_tombstones
to anon, authenticated;

drop policy if exists public_all_tenants on public.tenants;
create policy public_all_tenants on public.tenants for all to anon, authenticated using (true) with check (true);
drop policy if exists public_all_tenant_settings on public.tenant_settings;
create policy public_all_tenant_settings on public.tenant_settings for all to anon, authenticated using (true) with check (true);
drop policy if exists public_all_customers on public.customers;
create policy public_all_customers on public.customers for all to anon, authenticated using (true) with check (true);
drop policy if exists public_all_quotes on public.quotes;
create policy public_all_quotes on public.quotes for all to anon, authenticated using (true) with check (true);
drop policy if exists public_all_financial_transactions on public.financial_transactions;
create policy public_all_financial_transactions on public.financial_transactions for all to anon, authenticated using (true) with check (true);

alter default privileges in schema public grant all on tables to anon;

commit;
