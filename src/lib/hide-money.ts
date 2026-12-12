/**
 * Whether the home page opens with its amounts hidden ("৳ •••••"), shown with the eye button.
 * On unless turned off on the account page: someone looking over a shoulder sees nothing. Kept in
 * this browser only, like the theme.
 */
const KEY = "walletbot:hide-money";

export function hideMoney(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

const listeners = new Set<() => void>();

/** For useSyncExternalStore: told when the setting changes here or in another tab. */
export function subscribeHideMoney(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setHideMoney(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "0");
  } catch {
    // Storage blocked: stays on, the safe side.
  }
  listeners.forEach((l) => l());
}
