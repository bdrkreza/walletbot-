-- A wallet's balance now counts what happened after the balance was typed in by the date it
-- happened on (occurred_on), not by when the row was saved (created_at). Before, a CSV import of
-- last year's statement, or an entry dated before the balance was set, was saved "now" and so
-- was taken off the balance again, though the typed balance already reflected it.
--
-- The rule, in Dhaka time:
--   * a day after the day the balance was set: counted;
--   * the same day: counted only if saved after the balance was set (an entry written down
--     before setting it is already in the typed amount);
--   * a day before: not counted (already in the typed amount);
--   * a future date (rent dated the 30th): not counted until that day comes.
-- Same result type as before, so the function is replaced in place.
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
        ), 0),
    b.set_at,
    b.low_at
  from b;
$$;

grant execute on function public.wallet_totals() to authenticated;
