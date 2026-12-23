-- The warranty book (/warranty): things bought with a warranty, when, for how long, and where
-- from, with a notice before each one runs out (made by /api/cron/reminder). `tx` is the expense
-- the thing was bought with, when it was kept from one (its receipt photo is there): not a
-- reference, as the entry may be deleted on its own. Safe to run twice.
create table if not exists public.warranties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  bought_on date not null,
  months integer not null check (months between 1 and 240),
  seller text check (char_length(seller) <= 60),
  amount numeric check (amount >= 0 and amount < 1e11),
  note text check (char_length(note) <= 200),
  tx uuid,
  created_at timestamptz not null default now()
);

create index if not exists warranties_user on public.warranties (user_id, bought_on);

alter table public.warranties enable row level security;

drop policy if exists "own warranties" on public.warranties;
create policy "own warranties" on public.warranties
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.warranties to authenticated;

-- The notice a month before a warranty ends, and the day before.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month', 'bill', 'login', 'deposit', 'insight', 'warranty'));
