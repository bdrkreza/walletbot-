"use client";

import { useEffect } from "react";

/** Fields that type on one line, where the keyboard's Enter key can say what it will do. */
const LINE = 'input:not([type]), input[type="text"], input[type="number"], input[type="email"], input[type="tel"], input[type="password"], input[type="url"], input[type="search"]';

/** The fields of a form someone can type into next, in order. */
function typeable(form: HTMLFormElement) {
  return [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`${LINE}, textarea`)].filter(
    (el) => !el.disabled && !el.readOnly && el.tabIndex >= 0 && el.offsetParent !== null && !el.closest("[inert], [aria-hidden='true']"),
  );
}

function nextField(el: HTMLInputElement) {
  if (!el.form) return null;
  const list = typeable(el.form);
  return list[list.indexOf(el) + 1] ?? null;
}

/**
 * The keyboard's Enter key says what it does, as in Android apps: "Next" while there is another
 * field to fill in the form (and it moves there), "Done" on the last one (it saves the form, as
 * Enter always did), "Search" in a search box. Worked out when a field gets focus, so it is right
 * for whatever the form shows at that moment, from one place instead of on each of the app's
 * many fields.
 *
 * A field that names its own (enterKeyHint="send" on the chat box) keeps it, and so does Enter
 * there. Boxes of several lines are left alone: Enter starts a new line in them.
 *
 * It also turns off Chrome's autofill strip above the keyboard for fields outside a form (below).
 */
export default function KeyboardHints() {
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || !el.matches(LINE)) return;
      // Amounts, notes and names are not addresses or cards: without this, Chrome on Android puts
      // its autofill strip (key, card, pin) over the keyboard, taking a finger's height from the
      // screen. The app's forms say so themselves; this catches fields outside a form (search
      // boxes). A field that asks for autofill (login's email and password) says so and is kept.
      if (!el.hasAttribute("autocomplete") && !el.form?.hasAttribute("autocomplete")) el.setAttribute("autocomplete", "off");
      // Set by the screen itself: not ours to change.
      if (el.hasAttribute("enterkeyhint") && el.dataset.autoHint === undefined) return;
      const hint = el.type === "search" ? "search" : nextField(el) ? "next" : "done";
      el.setAttribute("enterkeyhint", hint);
      el.dataset.autoHint = "";
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.isComposing || e.defaultPrevented) return;
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || el.dataset.autoHint === undefined) return;
      if (el.getAttribute("enterkeyhint") !== "next") return;
      const next = nextField(el);
      if (!next) return;
      // The key said "Next": go to the next field instead of sending the form half filled.
      e.preventDefault();
      next.focus();
    };

    document.addEventListener("focusin", onFocus);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return null;
}
