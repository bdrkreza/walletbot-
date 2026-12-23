import { ownItems, type QueuedItem, changedRow } from "./offline-queue";
import type { TxRow } from "./queries";
import { cleanShop } from "./shops";
import { walletMeta } from "./wallets";

/**
 * Entries as they will be once what waits on this phone (lib/offline-queue) reaches the server:
 * new entries added, saved ones changed offline shown as changed, ones deleted offline left out.
 * So every screen counts the same as Home while offline. `from` and `to` are dates (`to` not
 * included): an entry changed to a date outside them leaves the list.
 * `waiting` maps a row's id to the waiting item behind it, for marking it and opening that item.
 * With nothing waiting, `rows` is the very array given (so memos downstream keep).
 */
export function withPending(
  saved: TxRow[],
  queue: QueuedItem[],
  me: string | null,
  from: string,
  to: string,
  colorFor: (category: string) => string,
): { rows: TxRow[]; waiting: Map<string, { row: TxRow; item: QueuedItem }> } {
  const savedIds = new Set(saved.map((r) => r.id));
  // Keyed by the row it shows as: a new entry's own id, or the saved entry it changes.
  const waiting = new Map<string, { row: TxRow; item: QueuedItem }>();
  const deleted = new Set<string>();
  for (const item of ownItems(queue, me)) {
    if (item.kind === "delete") {
      deleted.add(item.input.id);
      continue;
    }
    if (item.kind !== "entry") continue;
    const e = item.input;
    if (e.mode !== "expense" && e.mode !== "income") continue;
    // A new entry already saved shows as saved; a change shows over the entry it changes.
    const rowId = e.id ?? item.id;
    if (!e.id && savedIds.has(item.id)) continue;
    const name = e.category || "অন্যান্য";
    waiting.set(rowId, {
      item,
      row: {
        id: rowId,
        kind: e.mode,
        amount: e.amount,
        note: e.note.trim() || null,
        source: "text",
        occurred_on: e.date,
        wallet: walletMeta(e.wallet).id,
        sub: e.sub ?? null,
        category: { name, color: colorFor(name) },
        // Left out when the change doesn't say: the saved row's stays (below).
        ...(e.shop !== undefined ? { shop: e.mode === "expense" ? cleanShop(e.shop) || null : null } : {}),
      },
    });
  }
  if (!waiting.size && !deleted.size) return { rows: saved, waiting };

  const inRange = (r: TxRow) => r.occurred_on >= from && r.occurred_on < to;
  // New ones first, so after the (stable) sort they lead their day, as the newest do.
  const rows: TxRow[] = [];
  for (const [id, w] of waiting) if (!savedIds.has(id) && !changedRow(w.item) && inRange(w.row)) rows.push(w.row);
  for (const r of saved) {
    if (deleted.has(r.id)) continue;
    const changed = waiting.get(r.id)?.row;
    if (!changed) rows.push(r);
    else if (inRange(changed)) rows.push(changed.shop === undefined && r.shop !== undefined ? { ...changed, shop: r.shop } : changed);
  }
  rows.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  return { rows, waiting };
}
