-- The service role (the app's server code with SUPABASE_SERVICE_ROLE_KEY) gets past row-level
-- security, but still needs table privileges, and this project no longer grants them to new
-- tables by itself. account_recovery revoked everyone else and granted no one, so saving a
-- recovery email failed with "permission denied". The nightly reminder's tables get the same
-- grants, so it doesn't depend on defaults either (granting again changes nothing).
grant select, insert, update, delete on public.account_recovery to service_role;

grant select, delete on public.push_subscriptions to service_role;
grant select, insert, delete on public.notifications to service_role;
grant select, delete on public.ai_usage to service_role;
grant select on public.transactions to service_role;
