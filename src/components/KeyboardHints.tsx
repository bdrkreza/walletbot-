"use client";

import { useEffect } from "react";
import { isLineField, LINE, nextField } from "@/lib/form-fields";

/** Every field Chrome could offer to fill: the one-line ones and boxes of several lines. */
const FIELDS = `${LINE}, textarea`;

/**
 * Amounts, notes and names are not addresses or cards: without this, Chrome on Android puts its
 * autofill strip (key, card, pin) over the keyboard, taking a finger's height from the screen.
 * The app's forms say autocomplete="off", but newer Chrome looks at the field itself, so each
 * field gets its own, and before it has focus (Chrome decides about the strip as the field gets
 * it): set as the field comes onto the screen, which also covers the many fields that open
 * focused, with no touch first. A field that asks for autofill (login's email and password)
 * names its own and is kept, and so is one in a form that asks for it.
 */
function noAutofill(el: HTMLInputElement | HTMLTextAreaElement) {
  if (el.hasAttribute("autocomplete")) return;
  // A field drawn on the server that React has not taken over yet: marked now, React would find
  // the page changed under it. It is looked at again a moment later (later, below).
  if (!Object.keys(el).some((k) => k.startsWith("__reactFiber$"))) return later(el);
  const form = el.form?.getAttribute("autocomplete");
  if (form && form !== "off") return;
  el.setAttribute("autocomplete", "off");
}

/** Fields still waiting for React, marked once it has them: it takes a screen over in parts. */
const waiting = new Set<HTMLInputElement | HTMLTextAreaElement>();
let timer: ReturnType<typeof setTimeout> | undefined;
function later(el: HTMLInputElement | HTMLTextAreaElement) {
  waiting.add(el);
  timer ??= setTimeout(() => {
    timer = undefined;
    const now = [...waiting];
    waiting.clear();
    for (const field of now) if (field.isConnected) noAutofill(field);
  }, 250);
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
 * It also turns off Chrome's autofill strip above the keyboard on every field (noAutofill, above).
 */
export default function KeyboardHints() {
  useEffect(() => {
    // Fields as they come onto the screen (a sheet opening, a screen drawn), and those already there.
    const mark = (root: ParentNode) => root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS).forEach(noAutofill);
    mark(document);
    const watch = new MutationObserver((changes) => {
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(FIELDS)) noAutofill(node as HTMLInputElement | HTMLTextAreaElement);
          else if (node.firstElementChild) mark(node);
        }
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });

    const onFocus = (e: FocusEvent) => {
      const el = e.target;
      // A box of several lines: Enter starts a new line there. A one-line one (components/LineInput) is a field like the rest.
      if (el instanceof HTMLTextAreaElement && !isLineField(el)) return noAutofill(el);
      if (!isLineField(el)) return;
      noAutofill(el);
      // Set by the screen itself: not ours to change.
      if (el.hasAttribute("enterkeyhint") && el.dataset.autoHint === undefined) return;
      const hint = el instanceof HTMLInputElement && el.type === "search" ? "search" : nextField(el) ? "next" : "done";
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
      watch.disconnect();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return null;
}
