-- A colour the user picked for a notes folder. Folders are only names on notes, so the colour is
-- kept by name; a folder with no row here gets a colour picked from its name, as before.
create table public.note_folder_colors (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null check (color in ('sky', 'teal', 'green', 'yellow', 'orange', 'pink', 'violet', 'slate')),
  updated_at timestamptz not null default now(),
  primary key (user_id, name)
);

alter table public.note_folder_colors enable row level security;

create policy "own folder colors" on public.note_folder_colors
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.note_folder_colors to authenticated;
