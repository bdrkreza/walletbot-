/** Fields that type on one line, where the keyboard's Enter key can say what it will do. */
export const LINE =
  'input:not([type]), input[type="text"], input[type="number"], input[type="email"], input[type="tel"], input[type="password"], input[type="url"], input[type="search"], textarea[data-line]';

type Field = HTMLInputElement | HTMLTextAreaElement;

/** The fields of a form someone can type into next, in order. */
export function typeable(form: HTMLFormElement): Field[] {
  return [...form.querySelectorAll<Field>(`${LINE}, textarea`)].filter(
    (el) => !el.disabled && !el.readOnly && el.tabIndex >= 0 && el.offsetParent !== null && !el.closest("[inert], [aria-hidden='true']"),
  );
}

/** The field after this one in its form, if any. */
export function nextField(el: Field): Field | null {
  if (!el.form) return null;
  const list = typeable(el.form);
  return list[list.indexOf(el) + 1] ?? null;
}

/** A one-line field (an input, or a one-line box: components/LineInput). */
export function isLineField(el: EventTarget | null): el is Field {
  return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.matches(LINE);
}
