import type { EntryInput } from "@/app/[lang]/(app)/entry-actions";
import type { TransferInput } from "@/app/[lang]/(app)/transfer-actions";
import { createClient } from "@/lib/supabase/client";

/**
 * Entries made without a connection, kept in this browser until they can be sent. Each carries
 * the id of the account it was made in (`owner`), so a later sign-in to another account on the
 * same phone never sends it there, and its own `id`, which the server uses as the new row's id:
 * sending it twice (two tabs, or an answer lost on the way back) saves it once.
 */
export type QueuedItem = { id: string; at: number; owner?: string } & (
  | { kind: "entry"; input: EntryInput }
  | { kind: "transfer"; input: TransferInput }
);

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

/**
 * The signed-in account's id, read from the session this browser already holds, so it works
 * without a connection too. Null when signed out.
 */
export async function sessionUserId(): Promise<string | null> {
  try {
    const { data } = await createClient().auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

/** Keeps an entry to send later; `id` may be given so a send already tried keeps its id. */
export async function enqueue(item: Omit<QueuedItem, "id" | "at" | "owner"> & { id?: string }) {
  const owner = (await sessionUserId()) ?? undefined;
  write([...readQueue(), { ...item, id: item.id ?? crypto.randomUUID(), at: Date.now(), owner } as QueuedItem]);
}

export function dequeue(id: string) {
  write(readQueue().filter((x) => x.id !== id));
}

/** The items for this account (and any kept before items carried an account). */
export const ownItems = (items: QueuedItem[], me: string | null) => items.filter((x) => !x.owner || x.owner === me);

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
