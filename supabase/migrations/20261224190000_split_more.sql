-- Bill split (/split), more of it:
-- `splits`: each bill split, as it was shared and paid, for the list of past splits (which of its
--   dues are paid back is read from the dues themselves). `dues` holds the ids of the user's dues
--   it made (lent or borrowed), `transfers` the payments between others, `tx` the user's expense:
--   none of them references, as each may be deleted on its own.
-- `split_groups`: groups split with again and again (flatmates, the office lunch), their names.
-- `user_settings.pay_note`: where to send money (a bKash or Nagad number), put in the messages
--   that ask for a share.
-- Safe to run twice.
create table if not exists public.splits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text check (char_length(title) <= 60),
  total numeric not null check (total > 0 and total < 1e9),
  occurred_on date not null,
  people jsonb not null default '[]' check (jsonb_typeof(people) = 'array' and jsonb_array_length(people) <= 31),
  dues jsonb not null default '[]' check (jsonb_typeof(dues) = 'array' and jsonb_array_length(dues) <= 31),
  transfers jsonb not null default '[]' check (jsonb_typeof(transfers) = 'array' and jsonb_array_length(transfers) <= 60),
  tx uuid,
  created_at timestamptz not null default now()
);

create index if not exists splits_user on public.splits (user_id, occurred_on desc);

alter table public.splits enable row level security;
drop policy if exists "own splits" on public.splits;
create policy "own splits" on public.splits
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.splits to authenticated;

create table if not exists public.split_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  people jsonb not null default '[]' check (jsonb_typeof(people) = 'array' and jsonb_array_length(people) between 1 and 30),
  created_at timestamptz not null default now()
);

create index if not exists split_groups_user on public.split_groups (user_id);

alter table public.split_groups enable row level security;
drop policy if exists "own split groups" on public.split_groups;
create policy "own split groups" on public.split_groups
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.split_groups to authenticated;

alter table public.user_settings add column if not exists pay_note text check (char_length(pay_note) <= 120);
