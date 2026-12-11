-- A recovery email for phone-number accounts. Their sign-in address (8801…@phone…) receives no
-- mail, so a forgotten password could not be reset. The user adds a real email on the Account
-- page and proves it with a 6-digit code; "Forgot password?" with the phone number then mails a
-- reset link there.
--
-- Only the app's server (service role) reads and writes this table: it holds code hashes and
-- send counts, and it is looked up by phone number for someone who is not signed in.
create table public.account_recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- The account's sign-in address, to find it from a phone number.
  login_email text not null unique check (char_length(login_email) <= 254),
  -- The proven recovery email, and when it was proven.
  email text check (email is null or char_length(email) <= 254),
  verified_at timestamptz,
  -- An email being proven: its code (hashed), expiry and wrong tries.
  pending_email text check (pending_email is null or char_length(pending_email) <= 254),
  code_hash text check (code_hash is null or char_length(code_hash) <= 128),
  code_expires_at timestamptz,
  code_tries smallint not null default 0,
  -- Sends per Dhaka day, so the form can't be used to flood an inbox or the mail account.
  code_sent_at timestamptz,
  codes_day date,
  codes_today smallint not null default 0,
  reset_sent_at timestamptz,
  resets_day date,
  resets_today smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.account_recovery enable row level security;
-- No policies and no grants: only the service role gets in.
revoke all on public.account_recovery from anon, authenticated;
