/**
 * Focus for a field that should take the cursor as its sheet or screen opens, so the keyboard
 * comes up at once. Use it instead of React's autoFocus: `<input {...focusOnOpen()} />`.
 *
 * autoFocus makes the browser scroll the page to the field first, and the sheet jumps with it
 * while the keyboard is still coming up. Here focus skips that scroll; the app shell then
 * follows the keyboard on its own (ViewportFit). It runs as the field is put on the page, in the
 * same tap that opened it, which iPhone needs before it opens the keyboard. The cursor goes to
 * the end of any text already there. The data-autofocus mark lets a sheet holding such a field
 * rise gently instead of sliding all the way up against the keyboard (globals.css).
 */
export function focusField(el: HTMLInputElement | HTMLTextAreaElement | null) {
  if (!el || el === document.activeElement) return;
  el.focus({ preventScroll: true });
  try {
    el.setSelectionRange(el.value.length, el.value.length);
  } catch {
    // Number and email fields have no cursor position to set.
  }
}

export const focusOnOpen = (on = true) => (on ? { ref: focusField, "data-autofocus": "" } : {});
