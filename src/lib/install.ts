import { useSyncExternalStore } from "react";

/**
 * Whether the app can be installed, shared by the install banner and the Account page's button.
 *
 * Chrome and Edge fire `beforeinstallprompt` once per page load, possibly before React has
 * mounted anything, so the listener is attached as soon as this module loads and the event is
 * kept here until someone uses it. Client components only.
 */

/** Chrome's install event; not in TypeScript's DOM types. */
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface InstallState {
  /** Running as an installed app (home screen or desktop window). */
  installed: boolean;
  /** The browser can install it in one tap (Chrome, Edge, Samsung Internet…). */
  canPrompt: boolean;
  /** iPhone/iPad Safari: no install event, the user adds it from the Share menu. */
  ios: boolean;
}

const SERVER: InstallState = { installed: false, canPrompt: false, ios: false };

let event: InstallEvent | null = null;
let state: InstallState = SERVER;
const listeners = new Set<() => void>();

function update(next: Partial<InstallState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

if (typeof window !== "undefined") {
  state = { installed: isStandalone(), canPrompt: false, ios: isIosSafari() };
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep Chrome's own mini-bar away; the app asks in its own words
    event = e as InstallEvent;
    update({ canPrompt: true });
  });
  window.addEventListener("appinstalled", () => {
    event = null;
    update({ installed: true, canPrompt: false });
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstall(): InstallState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}

/** Opens the browser's install dialog. An event can be used once; Chrome sends a new one later. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const e = event;
  if (!e) return "unavailable";
  event = null;
  update({ canPrompt: false });
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome;
}
