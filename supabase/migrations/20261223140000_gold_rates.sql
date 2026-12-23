-- Gold and silver at today's price (/worth, /zakat). The rates per vori are set by the user (from
-- the jewellers' announced price) and kept once per account; a gold or silver asset keeps its
-- weight and metal, so its value follows the rate. Safe to run twice.
create table if not exists public.metal_rates (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  -- {"22": 150000, "21": …, "18": …, "trad": …, "silver": …}: taka per vori; checked by the app.
  rates jsonb not null default '{}'::jsonb check (jsonb_typeof(rates) = 'object' and pg_column_size(rates) < 1000),
  set_on date not null,
  updated_at timestamptz not null default now()
);

alter table public.metal_rates enable row level security;

drop policy if exists "own metal rates" on public.metal_rates;
create policy "own metal rates" on public.metal_rates
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.metal_rates to authenticated;

-- A gold or silver asset's weight (in vori) and metal ('22', '21', '18' karat, 'trad', 'silver').
alter table public.assets add column if not exists vori numeric check (vori > 0 and vori < 100000);
alter table public.assets add column if not exists metal text check (metal in ('22', '21', '18', 'trad', 'silver'));
