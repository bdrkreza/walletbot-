-- Folders for notes ("বাজার", "বিল"): a name on each note, '' for none. A folder is simply the
-- notes that share a name, so renaming or removing one changes those notes and nothing else.
alter table public.notes
  add column folder text not null default '' check (char_length(folder) <= 40);

-- "সম্প্রতি মোছা": a deleted note waits here for 30 days, so it can be brought back.
alter table public.notes
  add column deleted_at timestamptz;
