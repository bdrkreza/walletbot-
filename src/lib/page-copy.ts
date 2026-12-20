/**
 * Whether the screen was opened on the page kept on the phone (sw.js showed it at once, the fresh
 * one still coming). Set by components/OfflineSync from the service worker's word; read by
 * screens that keep their own copy of the data (lib/use-local-entries), which is then newer than
 * what the kept page holds and is shown instead.
 */
let keptCopy = false;
const listeners = new Set<() => void>();

export function setKeptCopy(on: boolean) {
  if (keptCopy === on) return;
  keptCopy = on;
  listeners.forEach((fn) => fn());
}

export const isKeptCopy = () => keptCopy;

export function subscribeKeptCopy(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
