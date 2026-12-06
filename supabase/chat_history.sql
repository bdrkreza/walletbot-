-- Chat history. Run once in Supabase Dashboard > SQL Editor (safe to re-run).

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,           -- reliable ordering within a batch insert
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('user', 'bot', 'entries')),
  text text,
  entries jsonb,                                      -- parsed entries for kind = 'entries'
  raw_text text,
  source text not null default 'text' check (source in ('text', 'voice')),
  status text check (status in ('pending', 'saved', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_seq on public.chat_messages (user_id, seq desc);

alter table public.chat_messages enable row level security;

drop policy if exists "own chat messages" on public.chat_messages;
create policy "own chat messages" on public.chat_messages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Table privileges for the API role (new Supabase projects no longer grant these automatically;
-- without them every query fails with "permission denied for table chat_messages"). RLS above
-- still limits each user to their own rows.
grant select, insert, update, delete on public.chat_messages to authenticated;
