-- Savings goals ("ঈদের জন্য ৳১০,০০০"): a target and how much is put aside so far.
-- Kept apart from income and expense: putting money aside does not change the balance.
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  target numeric(12,2) not null check (target > 0 and target < 1000000000),
  saved numeric(12,2) not null default 0 check (saved >= 0 and saved < 1000000000),
  deadline date,
  color text not null default '#12805A' check (char_length(color) <= 9),
  created_at timestamptz not null default now()
);

create index on public.goals (user_id);

alter table public.goals enable row level security;

create policy "own goals" on public.goals
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.goals to authenticated;
