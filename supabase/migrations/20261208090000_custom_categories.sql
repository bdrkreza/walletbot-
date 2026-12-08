-- The user's own categories live in the same table as the app's, marked custom,
-- with the look and types the app keeps in code for its own.
alter table public.categories
  add column if not exists custom boolean not null default false,
  add column if not exists icon text check (icon is null or char_length(icon) <= 30),
  add column if not exists group_id text check (group_id is null or char_length(group_id) <= 30),
  add column if not exists subs jsonb not null default '[]'::jsonb
    check (jsonb_typeof(subs) = 'array' and jsonb_array_length(subs) <= 12);
