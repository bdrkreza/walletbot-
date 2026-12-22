-- Savings schemes (/deposits): a DPS (a sum every month), an FDR (a sum once) and sanchayapatra
-- (a sum once, profit every month, every three months or at the end). What they are worth and what
-- is due is worked out by the app (lib/deposits.ts) from what is here. Safe to run twice.
create table if not exists public.deposits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('dps', 'fdr', 'sanchay')),
  name text not null check (char_length(name) between 1 and 40),
  amount numeric not null check (amount > 0 and amount < 1e11),
  rate numeric not null check (rate >= 0 and rate <= 50),
  start_on date not null,
  months integer not null check (months between 1 and 360),
  every integer not null default 0 check (every in (0, 1, 3)),
  tax numeric not null default 10 check (tax >= 0 and tax <= 100),
  closed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists deposits_user on public.deposits (user_id, created_at);

alter table public.deposits enable row level security;

drop policy if exists "own deposits" on public.deposits;
create policy "own deposits" on public.deposits
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.deposits to authenticated;

-- One more kind of notification: a DPS installment, a profit payment or a scheme's end tomorrow.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month', 'bill', 'login', 'deposit'));
