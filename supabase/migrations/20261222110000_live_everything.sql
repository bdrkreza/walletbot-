-- 1. Everything Home and the other screens show from the server follows a change made on
--    another phone while the app is open, not only the entries: wallets, dues, transfers,
--    budgets, repeating entries, installments, goals, assets, occasions (lib/live-changes).
-- 2. A deleted due, transfer, and the like leaves a note in deleted_rows as an entry's does: a
--    delete can't be heard through a filter, the note can.
-- 3. Dues and transfers say when they last changed, so a change made to one offline is made only
--    if nobody changed it meanwhile, as for entries.

-- 2. More tables may leave a note.
alter table public.deleted_rows drop constraint if exists deleted_rows_table_name_check;
alter table public.deleted_rows add constraint deleted_rows_table_name_check check (table_name in (
  'transactions', 'categories', 'debts', 'transfers', 'recurring', 'installments', 'goals', 'assets', 'event_budgets'
));

do $$
declare
  t text;
begin
  foreach t in array array['debts', 'transfers', 'recurring', 'installments', 'goals', 'assets', 'event_budgets'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_deleted', t);
    execute format('create trigger %I after delete on public.%I for each row execute function public.note_deleted_row()', t || '_deleted', t);
  end loop;
end;
$$;

-- 3. When each due and transfer last changed (kept by the same trigger as entries).
alter table public.debts add column if not exists updated_at timestamptz not null default clock_timestamp();
alter table public.transfers add column if not exists updated_at timestamptz not null default clock_timestamp();
drop trigger if exists debts_touch on public.debts;
create trigger debts_touch before update on public.debts
  for each row execute function public.touch_updated_at();
drop trigger if exists transfers_touch on public.transfers;
create trigger transfers_touch before update on public.transfers
  for each row execute function public.touch_updated_at();

-- 1. Heard through Realtime (each account hears only its own rows, by RLS).
do $$
declare
  t text;
begin
  foreach t in array array['debts', 'transfers', 'wallet_balances', 'user_settings', 'recurring', 'installments', 'goals', 'assets', 'event_budgets'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
