-- The price book (/prices): for an entry that is one thing bought by weight or count ("চাল ৫ কেজি
-- ৪২০ টাকা"), what it was and how much, in a base unit (kg, l or pc). The price is the entry's
-- amount over qty, read with the entry, so it follows the entry when its amount is changed, and
-- goes with it when it is deleted. Safe to run twice.
create table if not exists public.price_notes (
  transaction_id uuid primary key references public.transactions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  item text not null check (char_length(item) between 1 and 40),
  qty numeric not null check (qty > 0 and qty <= 100000),
  unit text not null check (unit in ('kg', 'l', 'pc')),
  created_at timestamptz not null default now()
);

create index if not exists price_notes_user_item on public.price_notes (user_id, item);

alter table public.price_notes enable row level security;

-- Own rows only, and only against one's own entries.
drop policy if exists "own price notes" on public.price_notes;
create policy "own price notes" on public.price_notes
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id = auth.uid())
  );

grant select, insert, update, delete on public.price_notes to authenticated;
