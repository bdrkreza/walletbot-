-- Bill split: a note of the user's own (what was eaten, where), shown with the past split.
-- It also goes in the expense's and the dues' notes. Safe to run twice.
alter table public.splits add column if not exists note text check (char_length(note) <= 150);
