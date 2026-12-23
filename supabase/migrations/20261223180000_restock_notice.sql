-- The notice the night before something bought again and again will be needed (lib/restock,
-- made by /api/cron/reminder). Safe to run twice.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('budget', 'due', 'low_balance', 'reminder', 'month', 'bill', 'login', 'deposit', 'insight', 'warranty', 'wish', 'restock'));
