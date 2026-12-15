-- What a person owns besides the money in their wallets (savings certificates, a DPS, gold,
-- land), at the value they put on it. Added to the wallets and the dues for "what I am worth".
-- Kept apart from income and expense: writing an asset down changes no balance.
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  kind text not null default 'other' check (kind in ('savings', 'gold', 'property', 'other')),
  amount numeric(14,2) not null check (amount >= 0 and amount < 100000000000),
  created_at timestamptz not null default now()
);

create index on public.assets (user_id);

alter table public.assets enable row level security;

create policy "own assets" on public.assets
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.assets to authenticated;
