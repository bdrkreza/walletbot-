-- The phones and browsers an account is signed in on, for "signed in on a new phone" alerts and
-- the list on the Account page. Each browser makes itself a random key and keeps it; a key the
-- account has not seen before, right after a password, Google or passkey login, is a new phone.
-- The browser can't be trusted to say what it is, so `label` is worked out by the server from the
-- request ("Android · Chrome").
-- Safe to run twice (it may first be pasted into the SQL Editor).
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  device_key uuid not null,
  label text not null check (char_length(label) between 1 and 60),
  -- The login session this phone is on now (the JWT's session_id).
  session_id uuid,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, device_key)
);

create index if not exists devices_user_seen on public.devices (user_id, last_seen_at desc);

alter table public.devices enable row level security;

drop policy if exists "own devices" on public.devices;
create policy "own devices" on public.devices
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, delete on public.devices to authenticated;
grant update (label, session_id, last_seen_at) on public.devices to authenticated;

-- One more kind of notification: a login on a phone the account had not been used on.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month', 'bill', 'login'));
