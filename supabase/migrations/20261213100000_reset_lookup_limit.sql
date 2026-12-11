-- "Forgot password?" for a phone number now says where the link went (a masked email), which
-- tells that the number has an account. To keep anyone from trying number after number, each
-- connection (a hash of its IP address, never the address itself) may look up so many numbers
-- an hour. Only the server (service role) uses it.
create table if not exists public.reset_lookups (
  ip_hash text not null,
  hour timestamptz not null,
  count integer not null default 0,
  primary key (ip_hash, hour)
);

alter table public.reset_lookups enable row level security;
revoke all on public.reset_lookups from anon, authenticated;
grant select, insert, update, delete on public.reset_lookups to service_role;

-- Counts one lookup for this connection in the current hour; true while within p_limit. Rows
-- older than a day go as it runs, so the table stays small.
create or replace function public.claim_reset_lookup(p_ip_hash text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  delete from public.reset_lookups where hour < now() - interval '1 day';
  insert into public.reset_lookups as r (ip_hash, hour, count)
  values (p_ip_hash, date_trunc('hour', now()), 1)
  on conflict (ip_hash, hour) do update set count = r.count + 1
  returning r.count into n;
  return n <= p_limit;
end;
$$;

revoke all on function public.claim_reset_lookup(text, integer) from public, anon, authenticated;
grant execute on function public.claim_reset_lookup(text, integer) to service_role;
