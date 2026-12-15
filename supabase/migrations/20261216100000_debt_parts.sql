-- A due paid back in parts stays one bill. Settling part of a due cuts it in two rows (the part
-- paid, settled; the rest, still open), and until now nothing said the two belong together, so
-- the app could not show "the rest of ৳300" or "৳100 of this came back earlier".
--   * debts.part_of: the id of the due the pieces were first cut from, the same on every piece
--     (the first one included). Null for a due that was never cut. It is a key the pieces share,
--     not a reference: deleting or restoring one piece leaves the others together.
alter table public.debts add column if not exists part_of uuid;

create index if not exists debts_part_of on public.debts (user_id, part_of) where part_of is not null;

-- Part payments made before this column: a cut keeps the person, the direction, the note, the
-- day and the creation time of the due it came from (the app copies the creation time on
-- purpose), so rows that share all of those are pieces of one bill.
with pieces as (
  select
    id,
    (array_agg(id) over (partition by user_id, person, direction, coalesce(note, ''), occurred_on, created_at order by id))[1] as first_id,
    count(*) over (partition by user_id, person, direction, coalesce(note, ''), occurred_on, created_at) as n
  from public.debts
  where part_of is null
)
update public.debts d
set part_of = p.first_id
from pieces p
where p.id = d.id and p.n > 1;
