-- Budgets for an occasion (ঈদ, a wedding, a trip): an amount for a few days, counted against
-- the expenses in those days, in the chosen categories and/or with the chosen #tag.
create table public.event_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  budget numeric(12,2) not null check (budget > 0 and budget < 1000000000),
  start_on date not null,
  end_on date not null,
  -- Expense category names; empty means every category.
  categories text[] not null default '{}' check (cardinality(categories) <= 40),
  -- Only entries with this #tag in the note (without the #), when set.
  tag text check (tag is null or char_length(tag) between 1 and 40),
  created_at timestamptz not null default now(),
  check (end_on >= start_on and end_on - start_on <= 366)
);

create index on public.event_budgets (user_id);

alter table public.event_budgets enable row level security;

create policy "own event budgets" on public.event_budgets
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.event_budgets to authenticated;
