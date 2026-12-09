-- Entries that repeat every month (rent, internet bill, mobile recharge, ...), added
-- automatically on their day, the way the salary is.
create table public.recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('expense', 'income')),
  amount numeric(12,2) not null check (amount > 0 and amount < 1000000000),
  -- Category name, as in categories.name; its row is created when the entry is first added.
  category text not null check (char_length(category) between 1 and 40),
  subcategory text check (subcategory is null or char_length(subcategory) <= 40),
  wallet text not null default 'cash' check (wallet in ('cash', 'bkash', 'nagad', 'bank')),
  note text check (note is null or char_length(note) <= 100),
  -- Day of the month (a later day than the month has means its last day).
  day smallint not null check (day between 1 and 31),
  -- 'YYYY-MM' of the last month it was added, so it is added once per month.
  last_month text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index on public.recurring (user_id);

alter table public.recurring enable row level security;

create policy "own recurring" on public.recurring
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.recurring to authenticated;
