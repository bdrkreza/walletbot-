-- Notes ("শনিবার বাজার ৪৯০ টাকা"): quick jottings kept in the app, which can later be turned
-- into entries through the AI chat. done_at says when that was last done, so the list can show
-- which notes are still waiting.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null default '' check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 5000),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.notes (user_id, updated_at desc);

alter table public.notes enable row level security;

create policy "own notes" on public.notes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.notes to authenticated;
