/**
 * Phone + PIN login. A PIN is 6 digits: a million values, which a script could run through, so it
 * is never the account's password. The password is the PIN put through a keyed hash with a secret
 * only the server has: whoever has the PIN but not the secret can't sign in straight with
 * Supabase, only through the server's action, which counts the tries (claim_pin_try) and locks the
 * number after a few wrong ones. This file is shared with the browser (the boxes check a PIN before
 * sending it); the secret part is in pin-server.ts.
 */

export const PIN_LENGTH = 6;

/** Six digits, Bangla ones turned into ASCII first; null otherwise. */
export function cleanPin(input: string): string | null {
  const d = String(input ?? "").replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6));
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(d) ? d : null;
}

/** A PIN anyone would try first: all one digit, or counting up or down (123456, 987654). */
export function easyPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  const steps = [...pin].map((c, i) => (i ? Number(c) - Number(pin[i - 1]) : 0)).slice(1);
  return steps.every((s) => s === 1) || steps.every((s) => s === -1);
}

/** Whole minutes from now until `until`, at least 1. */
export function minutesLeft(until: string | Date, now = Date.now()): number {
  return Math.max(1, Math.ceil((new Date(until).getTime() - now) / 60000));
}
