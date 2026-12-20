-- A change made on one phone shows on the others while they are open: each open app listens
-- (Supabase Realtime) for its own entries and categories changing, and for notes of rows deleted,
-- and then fetches what changed into its copy (lib/live-changes, lib/local-db). The event only
-- says "something changed"; the rows still come through the normal, RLS-checked fetch.
-- Realtime sends a row only to whom RLS lets read it, so each account hears only its own.
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['transactions', 'categories', 'deleted_rows'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
