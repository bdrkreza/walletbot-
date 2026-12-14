/**
 * A short buzz under the finger, as Android apps give: so a save, a delete or a slip is felt
 * as well as seen. Kept short and sparing, for the moments that matter, not every tap (the
 * ripple already answers those).
 *
 *   tap      a light tick: a bottom-nav tab, the mic starting
 *   hold     a long press was recognised (notes)
 *   success  saved: two soft pulses
 *   delete   something was removed: one firm pulse
 *   error    it didn't work: a sharper double pulse
 *
 * Phones without vibration (iPhone), computers, and a phone set to silence vibration simply
 * ignore it. The browser only allows it after the person has touched the page, which every
 * moment here follows.
 */
const PATTERNS = {
  tap: 8,
  hold: 12,
  success: [12, 70, 18],
  delete: 24,
  error: [28, 60, 28],
} satisfies Record<string, number | number[]>;

export type Haptic = keyof typeof PATTERNS;

export function haptic(kind: Haptic) {
  try {
    navigator.vibrate?.(PATTERNS[kind]);
  } catch {
    // Not allowed here (in a frame, before any touch): no buzz, nothing else changes.
  }
}
