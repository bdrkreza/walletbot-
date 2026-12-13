import { sessionUserId } from "./offline-queue";

/**
 * Notes written or deleted without a connection, kept in this browser until they can be sent.
 * One item per note: a later change replaces the earlier one, so only the latest text is sent.
 * Each carries the account it was written in (`owner`), so another account signed in on the same
 * phone never receives it. Notes keep the id made on the phone, so sending twice saves once.
 */
export interface OutboxNote {
  id: string;
  title: string;
  body: string;
  folder: string;
  doneAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OutboxItem = { op: "save" | "delete"; note: OutboxNote; owner?: string; at: number };

const KEY = "walletbot:note-outbox";
const listeners = new Set<() => void>();
// The same array while nothing changes, as useSyncExternalStore expects.
let cache: { raw: string | null; items: OutboxItem[] } = { raw: null, items: [] };
const EMPTY: OutboxItem[] = [];

export function readOutbox(): OutboxItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== cache.raw) cache = { raw, items: raw ? (JSON.parse(raw) as OutboxItem[]) : [] };
  } catch {
    cache = { raw: null, items: [] };
  }
  return cache.items;
}

export const serverOutbox = () => EMPTY;

function write(items: OutboxItem[]) {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full or blocked: nothing more can be kept.
  }
  listeners.forEach((l) => l());
}

export function subscribeOutbox(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Keeps a note's latest change to send later. */
export async function putNote(op: OutboxItem["op"], note: OutboxNote) {
  const owner = (await sessionUserId()) ?? undefined;
  const pick = ({ id, title, body, folder, doneAt, createdAt, updatedAt }: OutboxNote) => ({ id, title, body, folder, doneAt, createdAt, updatedAt });
  write([...readOutbox().filter((x) => x.note.id !== note.id), { op, note: pick(note), owner, at: Date.now() }]);
}

/** Forgets what was waiting for a note: sent, or undone. Returns it. */
export function takeNote(id: string): OutboxItem | undefined {
  const items = readOutbox();
  const item = items.find((x) => x.note.id === id);
  if (item) write(items.filter((x) => x !== item));
  return item;
}

export const ownNotes = (items: OutboxItem[], me: string | null) => items.filter((x) => !!me && x.owner === me);

/** True when the failure was the connection, not the server saying no. */
export const isOffline = (e: unknown) => (typeof navigator !== "undefined" && !navigator.onLine) || e instanceof TypeError;
