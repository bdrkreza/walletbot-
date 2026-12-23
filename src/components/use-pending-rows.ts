"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { catOf } from "@/lib/category-stats";
import { changedRow, dequeue, ownItems, readQueue, restoreQueued, serverQueue, sessionUserId, subscribeQueue, type DebtChange, type QueuedItem } from "@/lib/offline-queue";
import { withPending } from "@/lib/pending-rows";
import type { DebtRow, TxRow } from "@/lib/queries";
import { isWallet } from "@/lib/wallets";
import type { DebtSet } from "@/app/[lang]/(app)/entry-actions";
import { useAppUI } from "./AppUI";
import { useCatalog } from "./CatalogProvider";
import { useT } from "./LangProvider";
import { useDeleteEntry } from "./use-delete-entry";
import { readSent, serverSent, subscribeSent } from "@/lib/sent-items";

/**
 * The entries from `from` to `to` (dates, `to` not included) with what waits on this phone to be
 * sent laid over them (lib/pending-rows): added, changed, deleted. Every list of entries uses it,
 * so a screen never counts differently from Home while something is waiting.
 */
export function usePendingRows(saved: TxRow[], from: string, to: string) {
  const queue = useSyncExternalStore(subscribeQueue, readQueue, serverQueue);
  const catalog = useCatalog();
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    void sessionUserId().then(setMe);
  }, []);
  return useMemo(() => withPending(saved, queue, me, from, to, catalog.colorFor), [saved, queue, me, from, to, catalog]);
}

/**
 * Edit and delete for a row of such a list: a row still waiting opens (or drops) what waits
 * behind it, a saved one opens the entry sheet (or asks before deleting, lib: use-delete-entry).
 */
export function useRowActions(waiting: Map<string, { row: TxRow; item: QueuedItem }>) {
  const { openEntry, editQueued, toast } = useAppUI();
  const deleteEntry = useDeleteEntry();
  const t = useT();
  const edit = (row: TxRow) => {
    const w = waiting.get(row.id);
    if (w) return editQueued(w.item);
    openEntry(row.kind, {
      id: row.id,
      kind: row.kind,
      amount: row.amount,
      category: catOf(row),
      sub: row.sub,
      wallet: row.wallet,
      date: row.occurred_on,
      note: row.note ?? "",
      shop: row.shop,
      updated: row.updated_at,
    });
  };
  const remove = (row: TxRow) => {
    const w = waiting.get(row.id);
    // A new entry not sent yet: taken off this phone, with a moment to take it back. A saved entry
    // (changed offline or not) is deleted, offline too.
    if (w && !changedRow(w.item)) {
      dequeue(w.item.id);
      toast(t("১টি অফলাইন হিসাব মুছে ফেলা হলো", "1 offline entry deleted"), { label: t("ফেরান", "Undo"), run: () => restoreQueued(w.item) });
      return;
    }
    deleteEntry(row);
  };
  return { edit, remove };
}

/**
 * Dues with the changes waiting on this phone to be sent laid over them (lib/offline-queue):
 * settled, reopened or edited as the change says, deleted ones left out. `waiting` holds the ids
 * of those changed, to mark them.
 */
export function useWaitingDebts<D extends DebtRow & { settled: boolean }>(saved: D[]): { debts: D[]; waiting: Set<string> } {
  const queue = useSyncExternalStore(subscribeQueue, readQueue, serverQueue);
  // Just sent: laid over until the fresh rows are in, so a deleted due doesn't blink back.
  const sent = useSyncExternalStore(subscribeSent, readSent, serverSent);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    void sessionUserId().then(setMe);
  }, []);
  return useMemo(() => {
    const changes = new Map<string, DebtChange>();
    for (const { item: x } of sent) if (x.kind === "debt") changes.set(x.input.id, x.input);
    const waiting = new Set<string>();
    for (const x of ownItems(queue, me))
      if (x.kind === "debt") {
        changes.set(x.input.id, x.input);
        waiting.add(x.input.id);
      }
    if (!changes.size) return { debts: saved, waiting };
    const debts: D[] = [];
    for (const d of saved) {
      const c = changes.get(d.id);
      if (!c) debts.push(d);
      else if (c.set) debts.push(withSet(d, c.set));
    }
    return { debts, waiting };
  }, [saved, queue, sent, me]);
}

/** A due as a waiting change makes it. */
function withSet<D extends DebtRow & { settled: boolean }>(d: D, set: DebtSet): D {
  const out = { ...d };
  if (set.direction) out.direction = set.direction;
  if (set.person !== undefined) out.person = set.person;
  if (set.amount !== undefined) out.amount = set.amount;
  if (set.note !== undefined) out.note = set.note;
  if (set.occurred_on !== undefined) out.occurred_on = set.occurred_on;
  if (set.due_on !== undefined) out.due_on = set.due_on;
  if (set.wallet !== undefined) out.wallet = isWallet(set.wallet) ? set.wallet : null;
  if (set.settled !== undefined) {
    out.settled = set.settled;
    out.settled_wallet = set.settled && isWallet(set.settled_wallet) ? set.settled_wallet : null;
  }
  return out;
}

/** Transfers without those whose delete waits on this phone to be sent (lib/offline-queue). */
export function useWaitingTransfers<X extends { id: string }>(saved: X[]): X[] {
  const queue = useSyncExternalStore(subscribeQueue, readQueue, serverQueue);
  const sent = useSyncExternalStore(subscribeSent, readSent, serverSent);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    void sessionUserId().then(setMe);
  }, []);
  return useMemo(() => {
    const gone = new Set([...ownItems(queue, me), ...sent.map((x) => x.item)].flatMap((x) => (x.kind === "untransfer" ? [x.input.id] : [])));
    return gone.size ? saved.filter((x) => !gone.has(x.id)) : saved;
  }, [saved, queue, sent, me]);
}
