-- How long the AI chat takes to answer (Account → AI-র গতি): one row an answer, with the whole wait
-- on the server, the part spent asking the AI, the provider that answered (null when none did),
-- and each provider asked with its time and why it failed. Written by /api/parse and
-- /api/receipt after the answer has gone; rows older than 30 days are cleared by the nightly cron.
-- Safe to run twice.
create table if not exists public.ai_timings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  at timestamptz not null default now(),
  kind text not null check (kind in ('text', 'voice', 'photo')),
  provider text check (char_length(provider) <= 20),
  total_ms integer not null check (total_ms between 0 and 600000),
  ai_ms integer not null check (ai_ms between 0 and 600000),
  tries jsonb not null default '[]' check (jsonb_typeof(tries) = 'array' and jsonb_array_length(tries) <= 5)
);

create index if not exists ai_timings_user_at on public.ai_timings (user_id, at desc);
create index if not exists ai_timings_at on public.ai_timings (at);

alter table public.ai_timings enable row level security;

drop policy if exists "own ai timings" on public.ai_timings;
create policy "own ai timings" on public.ai_timings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert on public.ai_timings to authenticated;
