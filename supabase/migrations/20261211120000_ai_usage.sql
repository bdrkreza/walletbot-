-- One row per AI call a user makes (reading a message, a receipt photo, a period summary), so the
-- app can cap them per hour and per day: each call costs money with the AI provider, and before
-- this nothing stopped a signed-in account from making thousands. Rows older than two days are
-- no longer needed and are cleared by the nightly job.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('parse', 'receipt', 'summary')),
  created_at timestamptz not null default now()
);

create index on public.ai_usage (user_id, kind, created_at desc);

alter table public.ai_usage enable row level security;

create policy "own ai usage" on public.ai_usage
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The app counts and adds a user's own calls; it never changes or removes them.
grant select, insert on public.ai_usage to authenticated;
