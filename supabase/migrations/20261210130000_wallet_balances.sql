-- What each wallet really holds. The user says how much a wallet has "now"; from then on every
-- entry and transfer saved after that moment moves it. Wallets without a row are not tracked.
create table public.wallet_balances (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  wallet text not null check (wallet in ('cash', 'bkash', 'nagad', 'bank')),
  amount numeric(14,2) not null check (amount > -1e12 and amount < 1e12),
  set_at timestamptz not null default now(),
  primary key (user_id, wallet)
);

alter table public.wallet_balances enable row level security;

create policy "own wallet balances" on public.wallet_balances
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.wallet_balances to authenticated;

create index if not exists transactions_user_wallet_created on public.transactions (user_id, wallet, created_at);
create index if not exists transfers_user_created on public.transfers (user_id, created_at);

-- Each tracked wallet's balance now: the amount set, plus income, minus expenses (transfer charges
-- included), plus transfers in, minus transfers out, all saved after it was set.
-- security invoker: row level security still limits it to the caller's own rows.
create or replace function public.wallet_totals()
returns table (wallet text, balance numeric, set_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  select
    b.wallet,
    b.amount
      + coalesce((
          select sum(case when t.kind = 'income' then t.amount else -t.amount end)
          from transactions t
          where t.user_id = b.user_id and t.wallet = b.wallet and t.created_at > b.set_at
        ), 0)
      + coalesce((
          select sum(case when x.to_wallet = b.wallet then x.amount else -x.amount end)
          from transfers x
          where x.user_id = b.user_id and (x.to_wallet = b.wallet or x.from_wallet = b.wallet) and x.created_at > b.set_at
        ), 0),
    b.set_at
  from wallet_balances b
  where b.user_id = auth.uid();
$$;

grant execute on function public.wallet_totals() to authenticated;
