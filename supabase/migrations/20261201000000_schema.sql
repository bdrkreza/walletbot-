-- WalletBot schema. Run in Supabase Dashboard > SQL Editor.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  kind text not null check (kind in ('expense', 'income')),
  color text not null default '#12805A',
  monthly_budget numeric(12,2),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  category_id uuid references public.categories(id) on delete set null,
  kind text not null check (kind in ('expense', 'income')),
  amount numeric(12,2) not null check (amount > 0),
  note text,
  source text not null default 'text' check (source in ('text', 'voice')),
  raw_text text,
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  person text not null,
  direction text not null check (direction in ('lent', 'borrowed')),
  amount numeric(12,2) not null check (amount > 0),
  note text,
  settled boolean not null default false,
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index on public.transactions (user_id, occurred_on desc);
create index on public.debts (user_id, settled);

-- Row level security: each user sees only their own rows.
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.debts enable row level security;

create policy "own categories" on public.categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own transactions" on public.transactions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own debts" on public.debts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Table privileges for the API role (new Supabase projects no longer grant these automatically;
-- without them queries fail with "permission denied for table ..."). RLS above still applies.
grant select, insert, update, delete on public.categories, public.transactions, public.debts to authenticated;
