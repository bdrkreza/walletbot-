import type { KeyboardEvent } from "react";

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Arrow keys for a role="radiogroup" of buttons: move to the next or previous choice, as a radio
 * group does. Put it on the group; give the chosen button tabIndex 0 and the rest -1.
 * With `select`, the choice moved to is also chosen (clicked); without, Enter or Space chooses it.
 */
export function radioKeys(e: KeyboardEvent<HTMLElement>, select = true) {
  const step = STEP[e.key];
  if (!step) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const at = radios.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next = radios[(at + step + radios.length) % radios.length];
  next.focus();
  if (select) next.click();
}
