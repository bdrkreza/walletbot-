-- Money moved between the user's own wallets (bKash cash-out, bank to bKash, ...).
-- Not income or expense: it only changes which wallet holds the money. A charge paid
-- for the move is saved as an ordinary expense, linked here so both go together.
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  from_wallet text not null check (from_wallet in ('cash', 'bkash', 'nagad', 'bank')),
  to_wallet text not null check (to_wallet in ('cash', 'bkash', 'nagad', 'bank')),
  amount numeric(12,2) not null check (amount > 0),
  fee numeric(12,2) not null default 0 check (fee >= 0),
  fee_tx_id uuid references public.transactions(id) on delete set null,
  note text check (note is null or char_length(note) <= 100),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  check (from_wallet <> to_wallet)
);

create index on public.transfers (user_id, occurred_on desc);

alter table public.transfers enable row level security;

create policy "own transfers" on public.transfers
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.transfers to authenticated;
