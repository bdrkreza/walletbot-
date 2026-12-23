-- The business book (/business): a small shop's or a side business's money, kept apart from the
-- household's entries. `kind`: sale, cost, got (a customer paying back), paid (a supplier paid
-- back); `credit` marks a sale or a cost on credit, which needs the party it is owed by or to.
-- Safe to run twice.
create table if not exists public.biz_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('sale', 'cost', 'got', 'paid')),
  amount numeric not null check (amount > 0 and amount < 1e11),
  party text check (char_length(party) between 1 and 60),
  credit boolean not null default false,
  note text check (char_length(note) <= 200),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  check (credit = false or kind in ('sale', 'cost')),
  check (party is not null or (credit = false and kind in ('sale', 'cost')))
);

create index if not exists biz_entries_user on public.biz_entries (user_id, occurred_on);

alter table public.biz_entries enable row level security;

drop policy if exists "own biz entries" on public.biz_entries;
create policy "own biz entries" on public.biz_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.biz_entries to authenticated;
