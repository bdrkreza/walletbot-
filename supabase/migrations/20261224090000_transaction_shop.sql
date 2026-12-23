-- Spending by shop (/shops): the shop or place an expense was bought at, as the user or the AI
-- wrote it. Optional: every entry saved before has none. Safe to run twice.
alter table public.transactions
  add column if not exists shop text check (shop is null or char_length(shop) between 1 and 60);

create index if not exists transactions_user_shop on public.transactions (user_id, shop) where shop is not null;
