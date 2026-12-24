import { idbSet, idbUpdate } from "./idb-kv";
import { forgetPages } from "./offline-pages";
import type { DebtSet, EntryInput } from "@/app/[lang]/(app)/entry-actions";
import type { TransferInput } from "@/app/[lang]/(app)/transfer-actions";
import { wipeLocalCopies } from "./local-db-wipe";
import { forgetScreens } from "./remembered-screens";

/**
 * Entries made without a connection, kept in this browser until they can be sent. Each carries
 * the id of the account it was made in (`owner`), so a later sign-in to another account on the
 * same phone never sends it there, and its own `id`, which the server uses as the new row's id:
 * sending it twice (two tabs, or an answer lost on the way back) saves it once.
 *
 * The list lives in localStorage, which the app reads at once. A copy goes to IndexedDB, where
 * the service worker finds it: when the connection comes back while the app is closed, Android
 * wakes the service worker (Background Sync) and it sends them through /api/offline-sync. It notes
 * the ids it sent (SENT_KEY); the app takes those off its list when it next runs (absorbSent).
 */
export type QueuedItem = {
  id: string;
  at: number;
  owner?: string;
  /**
   * For a change to an entry already saved (an "entry" item with `input.id`, or a "delete"): when
   * the entry had last changed as this phone saw it. The server makes the change only if it still
   * has, so an older change arriving late never undoes a newer one made on another phone.
   */
  base?: string;
  /**
   * Made with a connection, and saved a moment later in the background (components/OfflineSync):
   * the screen shows it at once without saying it waits. If it can't be sent, it becomes an
   * ordinary waiting item (`unlive`), marked and listed as one.
   */
  live?: boolean;
} & (
  | { kind: "entry"; input: EntryInput }
  | { kind: "transfer"; input: TransferInput }
  | { kind: "delete"; input: DeleteInput }
  | { kind: "debt"; input: DebtChange }
  | { kind: "untransfer"; input: TransferDelete }
  | { kind: "action"; input: ActionCall }
);

/**
 * A change on another screen (lib/offline-actions): the action's name and what it was given, and
 * what the waiting list shows of it (`label`, and `amount` when there is one).
 */
export interface ActionCall {
  name: string;
  args: unknown[];
  label: string;
  amount?: number;
}

/** What the entry sheet can open again to change: a new entry or a transfer waiting, or an edit. */
export type EditableQueued = Extract<QueuedItem, { kind: "entry" | "transfer" }>;

/**
 * A change to a saved due made offline: `set` (settled, reopened, edited) or null to delete it,
 * with what the waiting list shows of the due.
 */
export interface DebtChange {
  id: string;
  set: DebtSet | null;
  person: string;
  amount: number;
  direction: "lent" | "borrowed";
}

/** A saved transfer to delete once back online, with what the waiting list shows of it. */
export interface TransferDelete {
  id: string;
  from: string;
  to: string;
  amount: number;
  fee: number;
  date: string;
}

/** A saved entry to delete once back online, with what the waiting list shows of it. */
export interface DeleteInput {
  id: string;
  kind: "expense" | "income";
  amount: number;
  category: string;
  note: string;
  date: string;
  wallet: string;
}

/** The saved entry an item changes or deletes; null for a new entry or a transfer. */
export const changedRow = (item: QueuedItem): string | null =>
  item.kind === "delete" ? item.input.id : item.kind === "entry" && item.input.id ? item.input.id : null;

const KEY = "walletbot:offline-queue";
/** In IndexedDB (lib/idb-kv), read by public/sw.js: the copy of the list, and the ids it sent. */
const COPY_KEY = "offline-queue";
const SENT_KEY = "offline-sent";
/** The Background Sync tag public/sw.js answers. */
const SYNC_TAG = "offline-queue";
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
  copyForWorker(items);
}

/**
 * Gives the service worker the list as it stands, and when anything is waiting, asks the phone to
 * wake it once there is a connection. Best effort: without IndexedDB or Background Sync (iPhone),
 * the app still sends the list itself whenever it is open.
 */
export function copyForWorker(items: QueuedItem[] = readQueue()) {
  void idbSet(COPY_KEY, items.length ? items : undefined).catch(() => {});
  if (items.length) askForSync();
}

type SyncRegistration = ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } };

/** Asks for a Background Sync (one per tag: asking again changes nothing). */
export function askForSync() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.ready.then((reg) => (reg as SyncRegistration).sync?.register(SYNC_TAG)).catch(() => {});
}

/**
 * Takes off the list what the service worker has sent (saved: their ids are noted in IndexedDB)
 * and forgets those notes. Returns how many were still on the list here.
 */
export async function absorbSent(): Promise<number> {
  let ids: string[] = [];
  try {
    await idbUpdate<string[]>(SENT_KEY, (old) => {
      ids = Array.isArray(old) ? old : [];
      return undefined;
    });
  } catch {
    return 0;
  }
  if (!ids.length) return 0;
  const done = new Set(ids);
  const items = readQueue();
  const left = items.filter((x) => !done.has(x.id));
  if (left.length !== items.length) write(left);
  return items.length - left.length;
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
    // Loaded when first needed, not with every screen: the library is the app's biggest piece.
    const { createClient } = await import("@/lib/supabase/client");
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
  setKnownUser(id);
  return id;
}

/**
 * Who is signed in, as known now without waiting: the id last seen in this browser until
 * sessionUserId has read the session. Screens read it at once (components/use-session-user), so
 * finding it out again each time a screen opens doesn't draw the screen once more.
 */
let knownUser: string | null | undefined;
const userListeners = new Set<() => void>();

export function readKnownUser(): string | null {
  if (knownUser === undefined) {
    try {
      knownUser = localStorage.getItem(ME_KEY);
    } catch {
      knownUser = null;
    }
  }
  return knownUser;
}

export function subscribeKnownUser(fn: () => void) {
  userListeners.add(fn);
  return () => void userListeners.delete(fn);
}

function setKnownUser(id: string | null) {
  if (id === readKnownUser()) return;
  knownUser = id;
  for (const fn of userListeners) fn();
}

/** On logout: this browser no longer belongs to that account. */
export function forgetSessionUser() {
  setKnownUser(null);
  try {
    localStorage.removeItem(ME_KEY);
  } catch {
    // Nothing kept.
  }
  forgetPages();
  // The entries kept on the phone go too (lib/local-db).
  void wipeLocalCopies();
  // And the screens last shown (lib/remembered-screens).
  forgetScreens();
}

/** Keeps an entry to send later; `id` may be given so a send already tried keeps its id. */
export async function enqueue(item: Omit<QueuedItem, "id" | "at" | "owner"> & { id?: string }) {
  const owner = (await sessionUserId()) ?? undefined;
  write([...readQueue(), { ...item, id: item.id ?? crypto.randomUUID(), at: Date.now(), owner } as QueuedItem]);
}

export function dequeue(id: string) {
  write(readQueue().filter((x) => x.id !== id));
}

/**
 * Keeps a change to a saved entry (an edit, or a delete) to send once back online. One entry has
 * at most one change waiting: a second replaces the first, keeping its place in line and the time
 * the entry was first seen at (`base`), which is what the server still has.
 */
export async function keepChange(change: { kind: "entry"; input: EntryInput & { id: string } } | { kind: "delete"; input: DeleteInput }, base: string, live = false) {
  const items = readQueue();
  const earlier = items.find((x) => changedRow(x) === change.input.id);
  if (earlier) {
    write(items.map((x) => (x === earlier ? ({ ...x, ...change, live: live && !!earlier.live } as QueuedItem) : x)));
    return;
  }
  const owner = (await sessionUserId()) ?? undefined;
  write([...readQueue(), { ...change, id: crypto.randomUUID(), at: Date.now(), owner, base, live } as QueuedItem]);
}

/** The live items couldn't be sent: from now on they wait as anything made offline does. */
export function unlive() {
  const items = readQueue();
  if (items.some((x) => x.live)) write(items.map((x) => (x.live ? { ...x, live: false } : x)));
}

/**
 * Keeps a change to a saved due to send once back online. One due has at most one change waiting:
 * a later one is laid over it (settled, then its amount changed: both), a delete replaces it, and
 * it keeps its place in line and `base`, the time the due was first seen at.
 */
export async function keepDebtChange(change: DebtChange, base: string, live = false) {
  const items = readQueue();
  const earlier = items.find((x): x is QueuedItem & { kind: "debt" } => x.kind === "debt" && x.input.id === change.id);
  if (earlier) {
    const set = change.set && earlier.input.set ? { ...earlier.input.set, ...change.set } : change.set;
    write(items.map((x) => (x === earlier ? ({ ...x, input: { ...change, set } } as QueuedItem) : x)));
    return;
  }
  const owner = (await sessionUserId()) ?? undefined;
  write([...items, { kind: "debt", input: change, id: crypto.randomUUID(), at: Date.now(), owner, base, ...(live ? { live } : {}) } as QueuedItem]);
}

/**
 * Keeps the delete of a saved transfer to send (once per transfer): `live` while online, so it is
 * gone from the screen at once and sent a moment later, or to wait for a connection.
 */
export async function keepTransferDelete(input: TransferDelete, base: string, live = false) {
  const items = readQueue();
  if (items.some((x) => x.kind === "untransfer" && x.input.id === input.id)) return;
  const owner = (await sessionUserId()) ?? undefined;
  write([...items, { kind: "untransfer", input, id: crypto.randomUUID(), at: Date.now(), owner, base, ...(live ? { live } : {}) } as QueuedItem]);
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
