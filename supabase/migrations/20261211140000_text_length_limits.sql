-- Length limits in the database itself. The app trims what it writes (notes to 100 characters,
-- names to 60), but a direct call with the public key, or a restored backup, went straight past
-- those limits, so one row could hold megabytes of text. These limits are looser than the app's,
-- so nothing the app writes is refused.
--
-- NOT VALID: the limits hold for every row written from now on, without checking (and possibly
-- failing on) rows already there.
alter table public.transactions
  add constraint transactions_note_length check (note is null or char_length(note) <= 500) not valid,
  add constraint transactions_raw_text_length check (raw_text is null or char_length(raw_text) <= 4000) not valid;

alter table public.debts
  add constraint debts_person_length check (char_length(person) <= 100) not valid,
  add constraint debts_note_length check (note is null or char_length(note) <= 500) not valid;

alter table public.categories
  add constraint categories_name_length check (char_length(name) <= 60) not valid;

alter table public.transfers
  add constraint transfers_note_length check (note is null or char_length(note) <= 500) not valid;
