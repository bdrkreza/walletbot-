-- The service role (server code only: the nightly cron, recovery mail, password-reset lookups)
-- could not read the tables made by later migrations, which granted only `authenticated`: so the
-- cron's notices from repeating entries, settings, savings schemes, warranties, the wish list and
-- the week's advice never went out. It bypasses RLS by design; this gives back the table rights a
-- Supabase project gives it by default, for every table now and every one made from here on.
-- Safe to run twice.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
