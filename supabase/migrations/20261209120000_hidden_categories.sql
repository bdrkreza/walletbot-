-- The app's categories a user has hidden: they leave the pickers and lists, while
-- the entries already in them keep their category.
alter table public.categories
  add column if not exists hidden boolean not null default false;
