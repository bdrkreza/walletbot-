-- Deleting an account failed ("Database error deleting user"): deleting the user takes its rows
-- with it (on delete cascade), each delete's trigger then noted the row in deleted_rows for the
-- phone's copy, under a user being deleted, and that note's own reference to auth.users refused it,
-- undoing the whole delete. A row whose account is gone needs no note (no phone will sync it), so
-- none is written then. The app also deletes those rows itself before the user (delete-actions.ts),
-- so it works before this has run too.
create or replace function public.note_deleted_row()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if exists (select 1 from auth.users where id = old.user_id) then
    insert into public.deleted_rows (user_id, table_name, row_id) values (old.user_id, tg_table_name, old.id);
  end if;
  return old;
end;
$$;
