-- Travel mode (/trip): a trip with a name, the tag its expenses carry, its days, an optional budget,
-- and the people who went with what each paid. One trip is on at a time (no end yet). Its
-- entries are found by their tag; the trip itself holds no money. Safe to run twice.
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 60),
  tag text not null check (char_length(tag) between 1 and 30),
  start_on date not null,
  end_on date check (end_on is null or end_on >= start_on),
  budget numeric check (budget is null or (budget > 0 and budget < 1e11)),
  people jsonb not null default '[]'::jsonb check (jsonb_typeof(people) = 'array' and jsonb_array_length(people) <= 20),
  dues_on date,
  created_at timestamptz not null default now()
);

create index if not exists trips_user on public.trips (user_id, start_on desc);
-- One trip on at a time: two would both want each new expense.
create unique index if not exists trips_one_running on public.trips (user_id) where end_on is null;

alter table public.trips enable row level security;

drop policy if exists "own trips" on public.trips;
create policy "own trips" on public.trips
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.trips to authenticated;
