-- When a due is to be paid back, for reminders. Null when no date was given.
alter table public.debts
  add column if not exists due_on date;
