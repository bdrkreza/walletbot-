-- Per-user settings: total monthly budget and the automatic monthly salary.
-- Applied with: npm run db:migrate

create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  -- Total spending limit for a month, across all categories. Null = not set.
  monthly_budget numeric(12,2) check (monthly_budget is null or monthly_budget > 0),
  -- Salary added automatically as income each month. Null = off.
  salary_amount numeric(12,2) check (salary_amount is null or salary_amount > 0),
  -- Day of the month it is added (a later day than the month has means its last day).
  salary_day smallint check (salary_day between 1 and 31),
  -- 'YYYY-MM' of the last month the salary was added, so it is added once per month.
  salary_last_month text,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "own settings" on public.user_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.user_settings to authenticated;
