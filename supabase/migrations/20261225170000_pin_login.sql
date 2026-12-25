-- Phone + 6-digit PIN login (login/pin-actions.ts).
--
-- A PIN has only a million values, so it is never the account's password itself: the password is
-- worked out from the PIN on the server with a secret (lib/pin.ts), and only the server's action
-- may turn a PIN into it. That action counts every try per number here first, so guessing a PIN
-- means waiting out longer and longer locks, from any number of connections.

create table if not exists public.pin_tries (
  phone text primary key,
  fails integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Only the service role reads or writes it (through the functions below): no policy, no grant.
alter table public.pin_tries enable row level security;

-- Counts a try before it is made (so tries sent at once are all counted), and answers whether it
-- may be made: locked_until is set when this number is locked, with the tries made so far.
-- Every 5th wrong try locks it: 15 minutes, then 30, 60 ... up to a day.
create or replace function public.claim_pin_try(p_phone text)
returns table (locked_until timestamptz, fails integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.pin_tries;
begin
  insert into public.pin_tries (phone) values (p_phone) on conflict (phone) do nothing;
  select * into r from public.pin_tries t where t.phone = p_phone for update;
  if r.locked_until is not null and r.locked_until > now() then
    return query select r.locked_until, r.fails;
    return;
  end if;
  update public.pin_tries t
  set fails = t.fails + 1,
      updated_at = now(),
      locked_until = case
        when (t.fails + 1) % 5 = 0
          then now() + least(interval '15 minutes' * power(2, (t.fails + 1) / 5 - 1), interval '24 hours')
        else null
      end
  where t.phone = p_phone
  returning t.fails into r.fails;
  return query select null::timestamptz, r.fails;
end;
$$;

-- The right PIN (or a new one set): the count starts again.
create or replace function public.clear_pin_tries(p_phone text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.pin_tries where phone = p_phone;
$$;

-- Which kind of phone account an address has: 'pin', 'password' (made before PINs), or no row.
-- The address too, as a phone account may still be on the old domain.
create or replace function public.phone_account(p_emails text[])
returns table (kind text, email text)
language sql
security definer
set search_path = ''
as $$
  select
    case when coalesce((u.raw_app_meta_data ->> 'pin')::boolean, false) then 'pin' else 'password' end,
    u.email::text
  from auth.users u
  where u.email = any (p_emails)
  order by u.created_at
  limit 1;
$$;

revoke all on function public.claim_pin_try(text) from public, anon, authenticated;
revoke all on function public.clear_pin_tries(text) from public, anon, authenticated;
revoke all on function public.phone_account(text[]) from public, anon, authenticated;
grant execute on function public.claim_pin_try(text) to service_role;
grant execute on function public.clear_pin_tries(text) to service_role;
grant execute on function public.phone_account(text[]) to service_role;
