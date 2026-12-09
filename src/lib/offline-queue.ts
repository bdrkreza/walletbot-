import type { EntryInput } from "@/app/[lang]/(app)/entry-actions";
import type { TransferInput } from "@/app/[lang]/(app)/transfer-actions";

/** Entries made without a connection, kept in this browser until they can be sent. */
export type QueuedItem = { id: string; at: number } & ({ kind: "entry"; input: EntryInput } | { kind: "transfer"; input: TransferInput });

const KEY = "walletbot:offline-queue";
const listeners = new Set<() => void>();
// The same array while nothing changes, as useSyncExternalStore expects.
let cache: { raw: string | null; items: QueuedItem[] } = { raw: null, items: [] };

export function readQueue(): QueuedItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== cache.raw) cache = { raw, items: raw ? (JSON.parse(raw) as QueuedItem[]) : [] };
  } catch {
    cache = { raw: null, items: [] };
  }
  return cache.items;
}

function write(items: QueuedItem[]) {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full or blocked: nothing more can be kept.
  }
  listeners.forEach((l) => l());
}

export function enqueue(item: Omit<QueuedItem, "id" | "at">) {
  write([...readQueue(), { ...item, id: crypto.randomUUID(), at: Date.now() } as QueuedItem]);
}

export function dequeue(id: string) {
  write(readQueue().filter((x) => x.id !== id));
}

export function subscribeQueue(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

const EMPTY: QueuedItem[] = [];
export const serverQueue = () => EMPTY;
