-- The shopping list (/shopping): what to buy, with how much, ticked off when bought. An item bought
-- with its price written down points at the expense made for it (`tx`; not a reference, so the
-- tick may arrive before the entry it names when both were made offline). Safe to run twice.
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  qty numeric check (qty > 0 and qty <= 100000),
  unit text check (unit in ('kg', 'g', 'l', 'ml', 'pc', 'dozen', 'hali')),
  done boolean not null default false,
  amount numeric check (amount > 0 and amount < 1e9),
  tx uuid,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists shopping_items_user on public.shopping_items (user_id, created_at);

alter table public.shopping_items enable row level security;

drop policy if exists "own shopping items" on public.shopping_items;
create policy "own shopping items" on public.shopping_items
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.shopping_items to authenticated;
