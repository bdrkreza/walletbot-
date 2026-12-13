-- The bottom bar's design and buttons, chosen on the account page, so every phone the user signs
-- in on shows the same bar. Null = the usual bar. The app checks the contents; the database only
-- keeps it a small object.
alter table public.user_settings
  add column nav_layout jsonb
  check (nav_layout is null or (jsonb_typeof(nav_layout) = 'object' and octet_length(nav_layout::text) <= 500));
