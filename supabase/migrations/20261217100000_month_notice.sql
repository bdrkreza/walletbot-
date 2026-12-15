-- One more kind of notification: a month's summary, made on its last night.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month'));
