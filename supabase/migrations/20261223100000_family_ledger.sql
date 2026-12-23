-- The family's shared ledger (/family): a few accounts share one list of household expenses. Only
-- this ledger is shared: every other table stays "own rows only". A ledger is made, and joined,
-- only through the functions below; an invite code is made by the ledger's owner, works for 48
-- hours and once, and tries at codes are limited, so a ledger can't be found by guessing.
-- Safe to run twice.

create table if not exists public.ledgers (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.ledger_members (
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- The name the member goes by in this ledger (never their email or phone).
  name text not null check (char_length(name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (ledger_id, user_id)
);
create index if not exists ledger_members_user on public.ledger_members (user_id);

create table if not exists public.ledger_invites (
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  expires_at timestamptz not null,
  used_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ledger_invites_ledger on public.ledger_invites (ledger_id);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references public.ledgers(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric not null check (amount > 0 and amount < 1e9),
  category text not null check (char_length(category) between 1 and 60),
  note text not null default '' check (char_length(note) <= 100),
  occurred_on date not null,
  created_at timestamptz not null default now()
);
create index if not exists ledger_entries_ledger on public.ledger_entries (ledger_id, occurred_on);

-- Tries at invite codes, to limit guessing (kept a day).
create table if not exists public.ledger_join_tries (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists ledger_join_tries_user on public.ledger_join_tries (user_id, at);

-- Whether the signed-in account is in a ledger. Security definer so the policies below can ask
-- it without the members table's own policy asking it again.
create or replace function public.is_ledger_member(p_ledger uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.ledger_members where ledger_id = p_ledger and user_id = auth.uid());
$$;

create or replace function public.is_ledger_owner(p_ledger uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.ledgers where id = p_ledger and owner = auth.uid());
$$;

alter table public.ledgers enable row level security;
alter table public.ledger_members enable row level security;
alter table public.ledger_invites enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.ledger_join_tries enable row level security;

-- Ledgers: seen by their members; renamed or deleted by their owner; made only by create_ledger.
drop policy if exists "members see ledger" on public.ledgers;
create policy "members see ledger" on public.ledgers for select using (public.is_ledger_member(id));
drop policy if exists "owner changes ledger" on public.ledgers;
create policy "owner changes ledger" on public.ledgers for update using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "owner deletes ledger" on public.ledgers;
create policy "owner deletes ledger" on public.ledgers for delete using (owner = auth.uid());

-- Members: seen by the other members; one's own name changed by oneself; a member leaves, or
-- the owner takes someone else out (the owner leaves by deleting the ledger). Added only by the
-- functions.
drop policy if exists "members see members" on public.ledger_members;
create policy "members see members" on public.ledger_members for select using (public.is_ledger_member(ledger_id));
drop policy if exists "member renames self" on public.ledger_members;
create policy "member renames self" on public.ledger_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "leave or remove" on public.ledger_members;
create policy "leave or remove" on public.ledger_members for delete using (
  (user_id = auth.uid() and not public.is_ledger_owner(ledger_id))
  or (public.is_ledger_owner(ledger_id) and user_id <> auth.uid())
);

-- Invites: seen and withdrawn by the owner; made only by ledger_invite.
drop policy if exists "owner sees invites" on public.ledger_invites;
create policy "owner sees invites" on public.ledger_invites for select using (public.is_ledger_owner(ledger_id));
drop policy if exists "owner withdraws invites" on public.ledger_invites;
create policy "owner withdraws invites" on public.ledger_invites for delete using (public.is_ledger_owner(ledger_id));

-- Entries: seen by the members; written by a member as themself; changed or deleted only by
-- whoever wrote them, while still a member.
drop policy if exists "members see entries" on public.ledger_entries;
create policy "members see entries" on public.ledger_entries for select using (public.is_ledger_member(ledger_id));
drop policy if exists "members write entries" on public.ledger_entries;
create policy "members write entries" on public.ledger_entries for insert with check (user_id = auth.uid() and public.is_ledger_member(ledger_id));
drop policy if exists "writer changes entry" on public.ledger_entries;
create policy "writer changes entry" on public.ledger_entries for update
  using (user_id = auth.uid() and public.is_ledger_member(ledger_id))
  with check (user_id = auth.uid() and public.is_ledger_member(ledger_id));
drop policy if exists "writer deletes entry" on public.ledger_entries;
create policy "writer deletes entry" on public.ledger_entries for delete using (user_id = auth.uid() and public.is_ledger_member(ledger_id));

-- Join tries: nobody reads or writes them but the function.

-- Only the columns meant to change can be changed: a member can't move into another ledger, nor
-- an owner hand a ledger over, by an update.
-- Whatever a project grants new tables by default is taken back first.
revoke all on public.ledgers, public.ledger_members, public.ledger_invites, public.ledger_entries from anon, authenticated;
grant select, delete on public.ledgers to authenticated;
grant update (name) on public.ledgers to authenticated;
grant select, delete on public.ledger_members to authenticated;
grant update (name) on public.ledger_members to authenticated;
grant select, delete on public.ledger_invites to authenticated;
grant select, insert, delete on public.ledger_entries to authenticated;
grant update (amount, category, note, occurred_on) on public.ledger_entries to authenticated;
revoke all on public.ledger_join_tries from anon, authenticated;

-- A new ledger, with its maker as owner and first member. At most 5 ledgers each.
create or replace function public.create_ledger(p_name text, p_me text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  made uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 40 or char_length(trim(coalesce(p_me, ''))) not between 1 and 40 then
    raise exception 'bad name';
  end if;
  if (select count(*) from ledger_members where user_id = me) >= 5 then raise exception 'too many ledgers'; end if;
  insert into ledgers (owner, name) values (me, trim(p_name)) returning id into made;
  insert into ledger_members (ledger_id, user_id, name) values (made, me, trim(p_me));
  return made;
end;
$$;

-- A fresh invite code for a ledger, by its owner: any older unused one stops working.
create or replace function public.ledger_invite(p_ledger uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  made text;
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  i int;
begin
  if me is null or not exists (select 1 from ledgers where id = p_ledger and owner = me) then raise exception 'not the owner'; end if;
  delete from ledger_invites where ledger_id = p_ledger and used_by is null;
  delete from ledger_invites where expires_at < now() - interval '7 days';
  loop
    -- Eight letters from 32 (no 0, O, 1 or I), each from the low five bits of a random byte of a
    -- v4 uuid (byte 6 holds the version, so it is skipped: 40 random bits in all).
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    made := '';
    foreach i in array array[0, 1, 2, 3, 4, 5, 7, 8] loop
      made := made || substr(letters, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from ledger_invites where code = made);
  end loop;
  insert into ledger_invites (code, ledger_id, expires_at) values (made, p_ledger, now() + interval '48 hours');
  return made;
end;
$$;

-- Joins the ledger a code is for: the code must be unused and in time, the ledger not full, and
-- the account must not have tried more than 10 codes in the last hour. Null for a wrong code.
create or replace function public.join_ledger(p_code text, p_me text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  inv ledger_invites%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  if char_length(trim(coalesce(p_me, ''))) not between 1 and 40 then raise exception 'bad name'; end if;
  delete from ledger_join_tries where at < now() - interval '1 day';
  if (select count(*) from ledger_join_tries where user_id = me and at > now() - interval '1 hour') >= 10 then
    raise exception 'too many tries';
  end if;
  insert into ledger_join_tries (user_id) values (me);

  select * into inv from ledger_invites where code = upper(trim(p_code)) for update;
  -- A wrong or spent code answers null rather than failing, so the try above is kept.
  if inv.code is null or inv.used_by is not null or inv.expires_at < now() then return null; end if;
  if exists (select 1 from ledger_members where ledger_id = inv.ledger_id and user_id = me) then return inv.ledger_id; end if;
  if (select count(*) from ledger_members where ledger_id = inv.ledger_id) >= 6 then raise exception 'ledger full'; end if;
  if (select count(*) from ledger_members where user_id = me) >= 5 then raise exception 'too many ledgers'; end if;

  insert into ledger_members (ledger_id, user_id, name) values (inv.ledger_id, me, trim(p_me));
  update ledger_invites set used_by = me where code = inv.code;
  return inv.ledger_id;
end;
$$;

revoke all on function public.is_ledger_member(uuid) from public, anon;
revoke all on function public.is_ledger_owner(uuid) from public, anon;
revoke all on function public.create_ledger(text, text) from public, anon;
revoke all on function public.ledger_invite(uuid) from public, anon;
revoke all on function public.join_ledger(text, text) from public, anon;
grant execute on function public.is_ledger_member(uuid) to authenticated;
grant execute on function public.is_ledger_owner(uuid) to authenticated;
grant execute on function public.create_ledger(text, text) to authenticated;
grant execute on function public.ledger_invite(uuid) to authenticated;
grant execute on function public.join_ledger(text, text) to authenticated;
