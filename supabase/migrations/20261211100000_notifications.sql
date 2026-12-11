-- Notifications behind the header's bell, with seen/unseen kept per user (so every phone and
-- browser agrees). A row is made once per event: `key` names the event (a budget passing 80% in
-- a month, a due's pay-back date coming, a wallet going low, the nightly reminder), and a second
-- insert of the same key is ignored. The text is not stored: `data` holds the figures and the
-- app writes the sentence in the reader's language.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  key text not null check (char_length(key) <= 200),
  kind text not null check (kind in ('budget', 'due', 'low_balance', 'reminder')),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 2000),
  created_at timestamptz not null default now(),
  -- When the user opened the bell after this arrived; null while unseen.
  read_at timestamptz,
  unique (user_id, key)
);

create index on public.notifications (user_id, created_at desc);
create index on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;

create policy "own notifications" on public.notifications
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The app adds events and marks them seen; nothing else about a row changes after it is made.
grant select, insert, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
