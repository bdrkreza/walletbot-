-- Savings challenges (/challenges): days without spending to reach, a category kept under a sum,
-- or a sum put aside each week, a little more each week. How far each has come is worked out by
-- the app (lib/challenges.ts) from the entries; only what was set, and the weeks marked, is here.
-- Safe to run twice.
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('nospend', 'cap', 'save')),
  name text not null check (char_length(name) between 1 and 40),
  start_on date not null,
  end_on date not null,
  target numeric not null default 0 check (target >= 0 and target < 1e11),
  category text check (char_length(category) <= 60),
  step numeric check (step > 0 and step < 1e9),
  ticks integer[] not null default '{}' check (cardinality(ticks) <= 60),
  created_at timestamptz not null default now(),
  check (end_on >= start_on and end_on - start_on < 366)
);

create index if not exists challenges_user on public.challenges (user_id, end_on);

alter table public.challenges enable row level security;

drop policy if exists "own challenges" on public.challenges;
create policy "own challenges" on public.challenges
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.challenges to authenticated;
