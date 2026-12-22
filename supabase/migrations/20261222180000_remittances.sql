-- Remittances (/remittance): money sent home from abroad, in its own currency, at the rate it was
-- received at, with the incentive on top. Each is also an income entry in taka (`tx`: not a
-- reference, as the entry is written by the same action and may be deleted on its own).
-- Safe to run twice.
create table if not exists public.remittances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  sender text not null default '' check (char_length(sender) <= 60),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fx_amount numeric not null check (fx_amount > 0 and fx_amount < 1e10),
  rate numeric not null check (rate > 0 and rate < 100000),
  incentive numeric not null default 0 check (incentive >= 0 and incentive <= 0.2),
  received_on date not null,
  wallet text not null default 'bank' check (wallet in ('cash', 'bkash', 'nagad', 'bank')),
  tx uuid,
  created_at timestamptz not null default now()
);

create index if not exists remittances_user on public.remittances (user_id, received_on);

alter table public.remittances enable row level security;

drop policy if exists "own remittances" on public.remittances;
create policy "own remittances" on public.remittances
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.remittances to authenticated;
