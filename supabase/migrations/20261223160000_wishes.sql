-- The wish list (/wishlist): things wanted, each left to wait some days before it is bought.
-- `since` is the day it was written, `until` the day the wait ends; `state` is what was decided:
-- waiting, bought, skipped (not needed after all, counted as money saved) or saving (made a goal).
-- `decided_on` is the day it was decided. Safe to run twice.
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  amount numeric not null check (amount > 0 and amount < 1e11),
  note text check (char_length(note) <= 200),
  since date not null,
  until date not null,
  state text not null default 'waiting' check (state in ('waiting', 'bought', 'skipped', 'saving')),
  decided_on date,
  created_at timestamptz not null default now(),
  check (until >= since and until - since <= 366)
);

create index if not exists wishes_user on public.wishes (user_id, until);

alter table public.wishes enable row level security;

drop policy if exists "own wishes" on public.wishes;
create policy "own wishes" on public.wishes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.wishes to authenticated;

-- The notice on the night a wish's wait ends.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month', 'bill', 'login', 'deposit', 'insight', 'warranty', 'wish'));
