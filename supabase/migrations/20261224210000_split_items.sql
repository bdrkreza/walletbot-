-- Bill split by item: the items kept with the split (each one's name, price and who had it; an
-- empty `who` is shared by all, the user written as ""), and what was added or taken off (VAT and
-- service charge as percents, tip and discount in taka), so a past split shows who had what.
-- Safe to run twice.
alter table public.splits add column if not exists items jsonb not null default '[]'
  check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60);
alter table public.splits add column if not exists extras jsonb;
