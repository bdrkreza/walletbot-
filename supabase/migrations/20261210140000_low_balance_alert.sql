-- A warning when a tracked wallet drops below an amount the user picks (e.g. bKash under ৳500).
alter table public.wallet_balances
  add column if not exists low_at numeric(14,2) check (low_at is null or (low_at >= 0 and low_at < 1e12));

-- wallet_totals() now also returns each wallet's warning amount; its result type changes, so it is
-- dropped and made again (same balance rule as before).
drop function if exists public.wallet_totals();

create function public.wallet_totals()
returns table (wallet text, balance numeric, set_at timestamptz, low_at numeric)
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
    b.set_at,
    b.low_at
  from wallet_balances b
  where b.user_id = auth.uid();
$$;

grant execute on function public.wallet_totals() to authenticated;
