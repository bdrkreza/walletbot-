/**
 * The trip that is on, as this phone knows it (travel mode, /trip): kept in localStorage so the
 * add-entry sheet and the chat can mark a new expense with its tag on the phone, where it is seen
 * and can be taken off, and a new entry waiting offline carries it too. Home and the trip screen
 * keep it as the server has it (`keepRunning`), so a trip started or ended on another phone is
 * followed the next time either opens.
 */
import { useSyncExternalStore } from "react";
import { onTrip, withTag, type RunningTrip } from "./trip";

const KEY = "walletbot:trip";
const EVENT = "walletbot:trip";

let raw: string | null = null;
let parsed: RunningTrip | null = null;

/** The running trip, or null; the same object while it hasn't changed. */
export function readRunning(): RunningTrip | null {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (now === raw) return parsed;
  raw = now;
  try {
    const v = now ? (JSON.parse(now) as RunningTrip) : null;
    parsed = v && typeof v.tag === "string" && typeof v.start === "string" && typeof v.name === "string" ? v : null;
  } catch {
    parsed = null;
  }
  return parsed;
}

/** Keeps the running trip (null: none), and tells the screens open on this phone. */
export function keepRunning(trip: RunningTrip | null) {
  try {
    const next = trip ? JSON.stringify({ id: trip.id, name: trip.name, tag: trip.tag, start: trip.start }) : null;
    if (next === localStorage.getItem(KEY)) return;
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Storage full or blocked: new expenses simply aren't marked.
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  // Another tab of the app.
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** The running trip, for a screen to show and use. */
export function useRunningTrip(): RunningTrip | null {
  return useSyncExternalStore(subscribe, readRunning, () => null);
}

/** Cards from the chat, each expense from the trip's first day on marked with its tag. */
export function tagForTrip<E extends { type: string; note: string; date: string }>(entries: E[], trip = readRunning()): E[] {
  if (!trip) return entries;
  return entries.map((e) => (e.type === "expense" && onTrip(trip, e.date) ? { ...e, note: withTag(e.note ?? "", trip.tag) } : e));
}
