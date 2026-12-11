-- Dues and split bills now move wallet money.
--   * debts.wallet: the wallet the money left (lent) or came into (borrowed) when the due was
--     made. Null for a due that never touched a wallet (an old due written down later), so every
--     due saved before this migration leaves balances as they were.
--   * debts.settled_wallet / settled_at: when a due is settled, the wallet the money came back
--     into (lent) or was paid from (borrowed), and when. Both are cleared if it is reopened.
alter table public.debts
  add column if not exists wallet text check (wallet in ('cash', 'bkash', 'nagad', 'bank')),
  add column if not exists settled_wallet text check (settled_wallet in ('cash', 'bkash', 'nagad', 'bank')),
  add column if not exists settled_at timestamptz;

-- Same rules as before for transactions and transfers (see 20261211110000), plus:
--   * a due counts on its occurred_on day, like a transaction: lent takes money out of its
--     wallet, borrowed puts money in;
--   * a settlement counts from settled_at, if that is after the balance was set: lent money
--     comes back in, borrowed money goes out.
create or replace function public.wallet_totals()
returns table (wallet text, balance numeric, set_at timestamptz, low_at numeric)
language sql
stable
security invoker
set search_path = public
as $$
  with b as (
    select
      w.user_id,
      w.wallet,
      w.amount,
      w.set_at,
      w.low_at,
      (w.set_at at time zone 'Asia/Dhaka')::date as set_day,
      (now() at time zone 'Asia/Dhaka')::date as today
    from wallet_balances w
    where w.user_id = auth.uid()
  )
  select
    b.wallet,
    b.amount
      + coalesce((
          select sum(case when t.kind = 'income' then t.amount else -t.amount end)
          from transactions t
          where t.user_id = b.user_id and t.wallet = b.wallet
            and t.occurred_on <= b.today
            and (t.occurred_on > b.set_day or (t.occurred_on = b.set_day and t.created_at > b.set_at))
        ), 0)
      + coalesce((
          select sum(case when x.to_wallet = b.wallet then x.amount else -x.amount end)
          from transfers x
          where x.user_id = b.user_id and (x.to_wallet = b.wallet or x.from_wallet = b.wallet)
            and x.occurred_on <= b.today
            and (x.occurred_on > b.set_day or (x.occurred_on = b.set_day and x.created_at > b.set_at))
        ), 0)
      + coalesce((
          select sum(case when d.direction = 'borrowed' then d.amount else -d.amount end)
          from debts d
          where d.user_id = b.user_id and d.wallet = b.wallet
            and d.occurred_on <= b.today
            and (d.occurred_on > b.set_day or (d.occurred_on = b.set_day and d.created_at > b.set_at))
        ), 0)
      + coalesce((
          select sum(case when d.direction = 'lent' then d.amount else -d.amount end)
          from debts d
          where d.user_id = b.user_id and d.settled and d.settled_wallet = b.wallet
            and d.settled_at > b.set_at
        ), 0),
    b.set_at,
    b.low_at
  from b;
$$;

grant execute on function public.wallet_totals() to authenticated;
