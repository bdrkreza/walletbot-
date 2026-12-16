import { lockState, markLocked } from "./app-lock";

/**
 * "আয় গোপন": when on (account page), income amounts are hidden on every screen until asked for,
 * and asking for them goes through the app lock when one is set. Off unless turned on. Kept in
 * this browser only, like the theme. Shown income hides again as soon as the app is left.
 */
const KEY = "walletbot:private-income";

let revealed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export function privateIncomeOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Whether income is to be hidden right now; a stable value for useSyncExternalStore. */
export const incomeHidden = () => privateIncomeOn() && !revealed;

function left() {
  if (document.visibilityState !== "hidden" || !revealed) return;
  revealed = false;
  tell();
}

export function subscribePrivateIncome(onChange: () => void) {
  if (!listeners.size) document.addEventListener("visibilitychange", left);
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
    if (!listeners.size) document.removeEventListener("visibilitychange", left);
  };
}

export function setPrivateIncome(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: stays as it was.
  }
  revealed = false;
  tell();
}

/**
 * Does something only its owner may: with an app lock set, the lock screen comes up first and
 * the thing is done once it has been opened with the PIN or fingerprint. With no lock, at once.
 */
function afterLock(then: () => void) {
  if (lockState() === "none") return then();
  const root = document.documentElement;
  markLocked();
  const seen = new MutationObserver(() => {
    if (root.classList.contains("locked")) return;
    seen.disconnect();
    then();
  });
  seen.observe(root, { attributes: true, attributeFilter: ["class"] });
}

/** Shows income until the app is left (through the app lock, when one is set). */
export function revealIncome() {
  afterLock(() => {
    revealed = true;
    tell();
  });
}

/** Turns "আয় গোপন" off (through the app lock, when one is set), then tells the caller. */
export function turnOffPrivateIncome(done: () => void) {
  afterLock(() => {
    setPrivateIncome(false);
    done();
  });
}

/** Hides income again without leaving the app. */
export function hideIncome() {
  revealed = false;
  tell();
}
