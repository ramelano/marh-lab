-- Undo the service_role table grants. Warning: the admin edge function's firm management and support mode will fail again (42501).
revoke select, insert, update, delete on public.tenants, public.tenant_settings, public.customers, public.quotes, public.financial_transactions, public.financial_transaction_tombstones from service_role;
