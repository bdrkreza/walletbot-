-- The week's advice (Home, and a notification on Friday night): a few lines about where the money
-- went lately, written once a week (`week`: the Saturday it starts on) in the reader's language,
-- with the figures they came from. Spending only. Safe to run twice.
create table if not exists public.insights (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  week date not null,
  lang text not null check (lang in ('bn', 'en')),
  lines text[] not null check (cardinality(lines) between 1 and 3),
  facts jsonb not null default '{}',
  -- Written by the AI, or from the figures alone when it couldn't be asked.
  by_ai boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, week)
);

alter table public.insights enable row level security;

drop policy if exists "own insights" on public.insights;
create policy "own insights" on public.insights
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.insights to authenticated;

-- One more kind of notification: the week's advice.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month', 'bill', 'login', 'deposit', 'insight'));
