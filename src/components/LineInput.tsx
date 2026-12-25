"use client";

import { useCallback, type ChangeEvent, type ComponentProps, type KeyboardEvent, type Ref } from "react";
import { nextField, typeable } from "@/lib/form-fields";

type Props = Omit<ComponentProps<"input">, "type" | "list" | "pattern" | "min" | "max" | "step"> & { type?: "text" };

/** Enter in a one-line box, as in an input. */
function enter(el: HTMLTextAreaElement) {
  // The key said "Next" (components/KeyboardHints): on to the next field.
  if (el.dataset.autoHint !== undefined && el.getAttribute("enterkeyhint") === "next") {
    const next = nextField(el);
    if (next) return next.focus();
  }
  // As an input's Enter: sends its form when the form has a send button or this is its only field.
  const form = el.form;
  if (!form) return;
  const send = form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
  if (send || typeable(form).length === 1) form.requestSubmit();
}

/** Some phone keyboards send a line break with no Enter key press first. */
function onLineBreak(e: InputEvent) {
  if (e.inputType !== "insertLineBreak" && e.inputType !== "insertParagraph") return;
  e.preventDefault();
  enter(e.target as HTMLTextAreaElement);
}

/**
 * An input sets its line in the middle of its height; a box starts at the top. Where the field is
 * taller than its line (h-12, min-h-11), the room left is split above and below it, as padding,
 * so the text sits where it did. Worked out again when the field changes size.
 */
function centre(el: HTMLTextAreaElement) {
  el.style.paddingTop = el.style.paddingBottom = "";
  const height = el.getBoundingClientRect().height;
  if (!height) return;
  const cs = getComputedStyle(el);
  const px = (v: string) => parseFloat(v) || 0;
  const line = px(cs.lineHeight) || px(cs.fontSize) * 1.5;
  const inner = height - px(cs.paddingTop) - px(cs.paddingBottom) - px(cs.borderTopWidth) - px(cs.borderBottomWidth);
  const room = (inner - line) / 2;
  if (room < 1) return;
  el.style.paddingTop = `${px(cs.paddingTop) + room}px`;
  el.style.paddingBottom = `${px(cs.paddingBottom) + room}px`;
}

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) ref.current = value;
}

/**
 * A one-line text field, for everything typed in the app but a login's email and password.
 * Chrome on Android puts its autofill strip (key, card, pin) over the keyboard on every one-line
 * input that has a password, an address or a card to offer, whatever autocomplete says (it heeds
 * "off" only for what was typed before), taking a finger's height from the screen; on a box of
 * several lines it never does. So this is such a box, one row high, that behaves as an input:
 * the text stays on one line, Enter moves to the next field or sends the form as an input's
 * would (never a new line), and line breaks pasted in become spaces.
 *
 * Takes an input's props (value, onChange, inputMode, enterKeyHint, ref...); refs and events are
 * the box's, which has the same value, focus, select and setSelectionRange.
 */
export default function LineInput({ ref, type: _type, size, onKeyDown, onChange, className, ...rest }: Props) {
  void _type;
  // The box itself, handed on as the input's ref, with the line-break listener on it (React's
  // own onBeforeInput doesn't say what kind of input it is).
  const attach = useCallback(
    (el: HTMLTextAreaElement | null) => {
      setRef(ref as Ref<HTMLTextAreaElement> | undefined, el);
      if (!el) return;
      el.addEventListener("beforeinput", onLineBreak);
      centre(el);
      let last = el.offsetHeight;
      const sized = new ResizeObserver(() => {
        if (el.offsetHeight === last) return;
        centre(el);
        last = el.offsetHeight;
      });
      sized.observe(el);
      return () => {
        sized.disconnect();
        el.removeEventListener("beforeinput", onLineBreak);
        setRef(ref as Ref<HTMLTextAreaElement> | undefined, null);
      };
    },
    [ref],
  );

  return (
    <textarea
      {...(rest as ComponentProps<"textarea">)}
      ref={attach}
      rows={1}
      // An input's width in letters (amounts grow as typed) is a box's columns.
      cols={size}
      data-line=""
      aria-multiline={false}
      className={className}
      onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
        onKeyDown?.(e as unknown as KeyboardEvent<HTMLInputElement>);
        if (e.defaultPrevented || e.key !== "Enter" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        enter(e.currentTarget);
      }}
      onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
        const el = e.currentTarget;
        if (/[\r\n]/.test(el.value)) {
          const at = el.selectionStart;
          el.value = el.value.replace(/\r?\n/g, " ");
          el.setSelectionRange(at, at);
        }
        onChange?.(e as unknown as ChangeEvent<HTMLInputElement>);
      }}
    />
  );
}
