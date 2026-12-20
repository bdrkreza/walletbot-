-- Entries and categories kept on the phone too (RxDB in the browser), so Home opens from the
-- phone at once and works without a connection. A phone asks "what changed since I last
-- looked?": that needs, for every row, when it last changed, and for a row that is gone, a note
-- that it was deleted (a deleted row can't say so itself).
-- Done here by triggers, so every way a row changes or goes (an entry edited, a category
-- deleted and its entries left without one, a backup restored, a CSV import) is caught without
-- the app having to remember it.

-- 1. When each row last changed. clock_timestamp(), not now(): the moment of the change itself,
--    not of the start of the transaction it was made in.
alter table public.transactions add column if not exists updated_at timestamptz not null default clock_timestamp();
alter table public.categories add column if not exists updated_at timestamptz not null default clock_timestamp();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at();
drop trigger if exists categories_touch on public.categories;
create trigger categories_touch before update on public.categories
  for each row execute function public.touch_updated_at();

-- What a phone reads: the rows changed after a moment, in order.
create index if not exists transactions_user_updated on public.transactions (user_id, updated_at, id);
create index if not exists categories_user_updated on public.categories (user_id, updated_at, id);

-- 2. Rows deleted, for phones to remove them too. Kept for 60 days (cleared by the nightly cron):
--    a phone that has not synced for longer starts over with a full copy.
create table if not exists public.deleted_rows (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  table_name text not null check (table_name in ('transactions', 'categories')),
  row_id uuid not null,
  deleted_at timestamptz not null default clock_timestamp()
);

create index if not exists deleted_rows_user_at on public.deleted_rows (user_id, deleted_at);

alter table public.deleted_rows enable row level security;

drop policy if exists "own deleted rows" on public.deleted_rows;
create policy "own deleted rows" on public.deleted_rows
  for select using (user_id = auth.uid());

-- Read only: rows are written by the trigger below, never by the app.
grant select on public.deleted_rows to authenticated;

-- Runs as the table's owner so it can write the note the user can't write directly. It writes
-- only the deleted row's own owner and id, so it gives nobody anything they didn't have.
create or replace function public.note_deleted_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.deleted_rows (user_id, table_name, row_id) values (old.user_id, tg_table_name, old.id);
  return old;
end;
$$;

revoke all on function public.note_deleted_row() from public;

drop trigger if exists transactions_deleted on public.transactions;
create trigger transactions_deleted after delete on public.transactions
  for each row execute function public.note_deleted_row();
drop trigger if exists categories_deleted on public.categories;
create trigger categories_deleted after delete on public.categories
  for each row execute function public.note_deleted_row();
