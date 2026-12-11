-- A phone that signs in to another account moves its push subscription to that account. The row
-- belongs to the previous account, which the new one can't delete under RLS, so the old route
-- failed and the phone kept getting the previous account's reminders. This function, run with
-- the owner's rights, does the move for the signed-in user only. Holding the endpoint and its
-- keys (which only that browser has) is the proof it is the same phone.
create or replace function public.claim_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or char_length(coalesce(p_p256dh, '')) not between 1 and 200
     or char_length(coalesce(p_auth, '')) not between 1 and 100 then
    raise exception 'bad subscription';
  end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, lang)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'bn' end);
end;
$$;

revoke all on function public.claim_push_subscription(text, text, text, text) from public;
grant execute on function public.claim_push_subscription(text, text, text, text) to authenticated;
