-- The type within a category (e.g. "rickshaw" under যাতায়াত); ids come from
-- src/lib/categories.ts. Null when no type was chosen.
alter table public.transactions
  add column if not exists subcategory text
  check (subcategory is null or char_length(subcategory) <= 40);
