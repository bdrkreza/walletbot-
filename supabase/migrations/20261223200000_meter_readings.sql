-- The electricity meter's readings (/power), written now and then, so the month's units and bill
-- can be worked out (lib/power). One a day: a second the same day replaces it. Safe to run twice.
create table if not exists public.meter_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  read_on date not null,
  reading numeric not null check (reading >= 0 and reading < 1e9),
  created_at timestamptz not null default now(),
  unique (user_id, read_on)
);

alter table public.meter_readings enable row level security;

drop policy if exists "own meter readings" on public.meter_readings;
create policy "own meter readings" on public.meter_readings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.meter_readings to authenticated;
