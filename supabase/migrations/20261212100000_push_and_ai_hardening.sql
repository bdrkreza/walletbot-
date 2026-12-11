-- Push subscriptions, AI caps and the last unbounded columns.

-- 1. Push subscriptions are written only through claim_push_subscription(), which checks the
--    endpoint is https and caps rows per account. Before, any signed-in account could insert rows
--    straight through the API with any endpoint (http, internal hosts, thousands of them), and the
--    nightly job, running with the service role, would send a request to each.
revoke insert, update on public.push_subscriptions from authenticated;

alter table public.push_subscriptions
  add constraint push_subscriptions_https check (endpoint ~ '^https://') not valid;

-- 2. Moving a phone's subscription to the signed-in account now needs that phone's keys. Before,
--    knowing an endpoint URL alone was enough to take another account's subscription.
create or replace function public.claim_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or char_length(coalesce(p_p256dh, '')) not between 1 and 200
     or char_length(coalesce(p_auth, '')) not between 1 and 100 then
    raise exception 'bad subscription';
  end if;
  if exists (
    select 1 from push_subscriptions s
    where s.endpoint = p_endpoint and s.user_id <> me and (s.p256dh <> p_p256dh or s.auth <> p_auth)
  ) then
    raise exception 'subscription belongs to another phone';
  end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, lang)
  values (me, p_endpoint, p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'bn' end);
  -- At most 10 phones or browsers per account: the newest are kept.
  delete from push_subscriptions
  where user_id = me
    and id not in (select id from push_subscriptions where user_id = me order by created_at desc limit 10);
end;
$$;

revoke all on function public.claim_push_subscription(text, text, text, text) from public;
grant execute on function public.claim_push_subscription(text, text, text, text) to authenticated;

-- 3. AI caps: count and record a call in one step, one at a time per account and kind. Before,
--    the app counted, then inserted, so a burst of parallel requests all passed the count.
--    Returns true when the call may go ahead (and has been recorded).
create or replace function public.claim_ai_use(p_kind text, p_hour int, p_day int)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext(me::text || ':' || p_kind));
  if (select count(*) from ai_usage where user_id = me and kind = p_kind and created_at > now() - interval '1 hour') >= p_hour
     or (select count(*) from ai_usage where user_id = me and kind = p_kind and created_at > now() - interval '1 day') >= p_day then
    return false;
  end if;
  insert into ai_usage (user_id, kind) values (me, p_kind);
  return true;
end;
$$;

revoke all on function public.claim_ai_use(text, int, int) from public;
grant execute on function public.claim_ai_use(text, int, int) to authenticated;

-- 4. Size limits on the columns the last round missed (NOT VALID: rows already there are left).
alter table public.chat_messages
  add constraint chat_messages_text_length check (text is null or char_length(text) <= 8000) not valid,
  add constraint chat_messages_raw_text_length check (raw_text is null or char_length(raw_text) <= 4000) not valid,
  add constraint chat_messages_entries_size check (entries is null or pg_column_size(entries) <= 50000) not valid;

alter table public.categories
  add constraint categories_color_length check (color is null or char_length(color) <= 32) not valid,
  add constraint categories_subs_size check (pg_column_size(subs) <= 8000) not valid;

alter table public.notifications
  add constraint notifications_data_size check (pg_column_size(data) <= 4000) not valid;
