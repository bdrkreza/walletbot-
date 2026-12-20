import type { QueuedItem } from "./offline-queue";

/**
 * Changes just sent from the waiting list (components/OfflineSync), kept on the screen a little
 * longer: an item leaves the list the moment it is saved, and the screen's fresh figures come a
 * moment after; laid over the screen meanwhile (components/use-waiting-items), what was just
 * added never blinks out and back in. Each screen lays them so that one already in the fresh
 * figures changes nothing (lib/waiting-apply).
 */
const KEEP_MS = 30_000;

let sent: { item: QueuedItem; at: number }[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function noteSent(item: QueuedItem) {
  const now = Date.now();
  sent = [...sent.filter((x) => now - x.at < KEEP_MS && x.item.id !== item.id), { item, at: now }];
  notify();
  setTimeout(() => {
    const later = Date.now();
    const left = sent.filter((x) => later - x.at < KEEP_MS);
    if (left.length !== sent.length) {
      sent = left;
      notify();
    }
  }, KEEP_MS + 50);
}

export function readSent() {
  return sent;
}

const none: typeof sent = [];
export const serverSent = () => none;

export function subscribeSent(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
