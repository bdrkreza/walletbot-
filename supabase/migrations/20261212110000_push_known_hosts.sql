-- Push subscriptions only to the browsers' push services (Chrome/Edge/Samsung via FCM, Firefox,
-- Windows, Safari). Before, any https address was taken, and the nightly job, which runs with
-- full rights, would send a request to it. The same list is in src/lib/push-hosts.ts.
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
  if p_endpoint is null or char_length(p_endpoint) > 1000
     or p_endpoint !~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.services\.mozilla\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com|web\.push\.apple\.com)/'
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
