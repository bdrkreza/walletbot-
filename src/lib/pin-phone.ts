import { normalizePhone } from "./phone";

/**
 * The number last logged in with a PIN on this phone, so the next login asks only for the PIN
 * ("অন্য নম্বর" forgets it). Only the number is kept, never the PIN, and only in this browser.
 * It outlives logging out on purpose: that is when it is needed.
 */
const KEY = "walletbot:pin-phone";

export function rememberPinPhone(phone: string) {
  try {
    localStorage.setItem(KEY, phone);
  } catch {
    // Storage blocked: the number is typed each time.
  }
}

/** The kept number ("8801…"), or null when there is none or it no longer reads as a number. */
export function rememberedPinPhone(): string | null {
  try {
    const v = localStorage.getItem(KEY);
    return v ? normalizePhone(v) : null;
  } catch {
    return null;
  }
}

export function forgetPinPhone() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
