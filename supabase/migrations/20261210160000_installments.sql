-- Installments (কিস্তি / EMI): a loan or a purchase paid back in fixed monthly amounts.
-- Paying one adds an expense; the row counts how many are paid and how much.
create table public.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  monthly numeric(12,2) not null check (monthly > 0 and monthly < 1000000000),
  months smallint not null check (months between 1 and 600),
  paid_count smallint not null default 0 check (paid_count >= 0 and paid_count <= months),
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  -- Month of the first installment ('YYYY-MM') and its day of the month.
  start_month text not null check (start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  day smallint not null check (day between 1 and 31),
  -- Expense category name, as in categories.name.
  category text not null check (char_length(category) between 1 and 40),
  subcategory text check (subcategory is null or char_length(subcategory) <= 40),
  wallet text not null default 'cash' check (wallet in ('cash', 'bkash', 'nagad', 'bank')),
  created_at timestamptz not null default now()
);

create index on public.installments (user_id);

alter table public.installments enable row level security;

create policy "own installments" on public.installments
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.installments to authenticated;
