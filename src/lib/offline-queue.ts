import { forgetPages } from "./offline-pages";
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

const ME_KEY = "walletbot:me";

/**
 * The signed-in account's id, read from the session this browser already holds, so it works
 * without a connection too. An access token older than an hour can't be refreshed offline, and
 * then the session reads as empty: the id last seen in this browser stands in for it, until
 * logout clears it (forgetSessionUser). Null when signed out.
 */
export async function sessionUserId(): Promise<string | null> {
  let id: string | null = null;
  try {
    const { data } = await createClient().auth.getSession();
    id = data.session?.user.id ?? null;
  } catch {
    // Read below.
  }
  try {
    if (id) localStorage.setItem(ME_KEY, id);
    else id = localStorage.getItem(ME_KEY);
  } catch {
    // Storage blocked: only the live session counts.
  }
  return id;
}

/** On logout: this browser no longer belongs to that account. */
export function forgetSessionUser() {
  try {
    localStorage.removeItem(ME_KEY);
  } catch {
    // Nothing kept.
  }
  forgetPages();
}

/** Keeps an entry to send later; `id` may be given so a send already tried keeps its id. */
export async function enqueue(item: Omit<QueuedItem, "id" | "at" | "owner"> & { id?: string }) {
  const owner = (await sessionUserId()) ?? undefined;
  write([...readQueue(), { ...item, id: item.id ?? crypto.randomUUID(), at: Date.now(), owner } as QueuedItem]);
}

export function dequeue(id: string) {
  write(readQueue().filter((x) => x.id !== id));
}

/** What an item holds, without the bookkeeping kept for it. */
export type QueuedContent = { kind: "entry"; input: EntryInput } | { kind: "transfer"; input: TransferInput };

/**
 * Changes what a waiting item holds, keeping its id (so it still saves once), time and place in
 * line. False when it is no longer waiting: sent meanwhile, or deleted in another tab.
 */
export function updateQueued(id: string, content: QueuedContent): boolean {
  const items = readQueue();
  if (!items.some((x) => x.id === id)) return false;
  write(items.map((x) => (x.id === id ? ({ ...x, ...content } as QueuedItem) : x)));
  return true;
}

/** Puts a deleted item back where it stood in line (undo). */
export function restoreQueued(item: QueuedItem) {
  const items = readQueue().filter((x) => x.id !== item.id);
  const at = items.findIndex((x) => x.at > item.at);
  write(at < 0 ? [...items, item] : [...items.slice(0, at), item, ...items.slice(at)]);
}

/** The items made in this account. One with no account known is never sent to whoever signs in. */
export const ownItems = (items: QueuedItem[], me: string | null) => items.filter((x) => !!me && x.owner === me);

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
