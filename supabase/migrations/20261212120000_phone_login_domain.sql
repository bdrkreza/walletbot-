-- Phone-number accounts sign in with an internal address, 8801…@<domain>. It was walletbot.app,
-- a domain this app does not own. Supabase's password-reset endpoint is public, so a reset mail
-- to that address would reach whoever receives walletbot.app's mail, and they could take the
-- account over. The accounts move to phone.bdwallet.vercel.app, under the app's own Vercel
-- address, where no one receives mail. The app logs in with either address (src/lib/phone.ts).
--
-- An account is moved only if no account already has its new address.
update auth.users u
set email = regexp_replace(u.email, '@walletbot\.app$', '@phone.bdwallet.vercel.app'),
    raw_user_meta_data = case
      when u.raw_user_meta_data ? 'email'
        then jsonb_set(u.raw_user_meta_data, '{email}', to_jsonb(regexp_replace(u.email, '@walletbot\.app$', '@phone.bdwallet.vercel.app')))
      else u.raw_user_meta_data
    end,
    updated_at = now()
where u.email ~ '^8801[0-9]{9}@walletbot\.app$'
  and not exists (
    select 1 from auth.users o
    where o.email = regexp_replace(u.email, '@walletbot\.app$', '@phone.bdwallet.vercel.app')
  );

-- The email sign-in identity carries the address too.
update auth.identities i
set identity_data = jsonb_set(i.identity_data, '{email}', to_jsonb(u.email)),
    updated_at = now()
from auth.users u
where i.user_id = u.id
  and i.provider = 'email'
  and u.email ~ '^8801[0-9]{9}@phone\.bdwallet\.vercel\.app$'
  and i.identity_data ->> 'email' ~ '@walletbot\.app$';
