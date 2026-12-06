-- Which wallet or account a transaction was paid from or into.
alter table public.transactions
  add column if not exists wallet text not null default 'cash'
  check (wallet in ('cash', 'bkash', 'nagad', 'bank'));
