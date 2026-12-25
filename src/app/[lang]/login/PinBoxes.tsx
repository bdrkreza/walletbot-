"use client";

import { useState, type Ref } from "react";

/** Bangla digits to ASCII, anything else out, six at most. */
const digits = (v: string) => v.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6)).replace(/\D/g, "").slice(0, 6);

/**
 * The PIN's one real field, unseen, for a screen that keeps it mounted from before the PIN is asked
 * (the login): the number's arrow moves the focus here while it is still pressed, and the field is
 * never replaced on the way to the PIN, so the phone's keyboard never goes down. (Android drops the
 * keyboard when the focused field leaves the page, and won't raise it for a focus that comes after
 * a wait, without a finger on the screen.) Its boxes are PinBoxes with `field`.
 */
export function PinField({
  ref,
  id,
  label,
  value,
  onChange,
  onDone,
  busy,
  onFocusChange,
  autoComplete = "current-password",
}: {
  ref: Ref<HTMLInputElement>;
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onDone: (v: string) => void;
  /** Read-only, never disabled (a disabled field loses the focus, and the keyboard with it). */
  busy?: boolean;
  onFocusChange: (focused: boolean) => void;
  autoComplete?: "current-password" | "new-password";
}) {
  return (
    <input
      ref={ref}
      id={id}
      aria-label={label}
      type="password"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete={autoComplete}
      maxLength={6}
      value={value}
      readOnly={busy}
      enterKeyHint="done"
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      onChange={(e) => {
        if (busy) return;
        const v = digits(e.target.value);
        onChange(v);
        if (v.length === 6) onDone(v);
      }}
      className="pointer-events-none fixed top-0 left-0 h-10 w-10 text-base opacity-0"
    />
  );
}

/**
 * Six pressed-in boxes for a 6-digit PIN, a dot in each one filled. One real field lies over them,
 * unseen, so the phone's number pad opens, a password manager can fill it, and a tap anywhere on the
 * boxes types into it. The sixth digit calls `onDone` at once: no button to press.
 *
 * While a PIN is checked it is `busy`: read-only, not disabled, because a disabled field loses its
 * focus and the phone's keyboard goes down; a wrong PIN then had to be tapped again to type.
 */
export default function PinBoxes({
  id,
  label,
  value,
  onChange,
  onDone,
  shaking,
  onShaken,
  disabled,
  busy,
  autoFocus,
  autoComplete = "current-password",
  field,
}: {
  /** The boxes of a PinField kept elsewhere: pressing them focuses it, and they show where it types. */
  field?: { focused: boolean; onPress: () => void };
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  onDone: (v: string) => void;
  shaking?: boolean;
  onShaken?: () => void;
  disabled?: boolean;
  busy?: boolean;
  autoFocus?: boolean;
  autoComplete?: "current-password" | "new-password";
}) {
  const [own, setFocused] = useState(false);
  const focused = field ? field.focused : own;
  return (
    <div
      id={field ? id : undefined}
      className={`relative ${shaking ? "login-shake" : ""} ${field ? "cursor-pointer scroll-my-6" : ""}`}
      onAnimationEnd={onShaken}
      // The press keeps the focus where it is (no blur, so the keyboard stays) and hands it to the field.
      onMouseDown={field ? (e) => e.preventDefault() : undefined}
      onClick={field?.onPress}
    >
      <div className="flex justify-between gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => {
          const filled = i < value.length;
          const here = focused && (i === value.length || (i === 5 && value.length === 6));
          return (
            <span
              key={i}
              data-here={here || undefined}
              className="pin-box soft-in-sm flex h-14 flex-1 items-center justify-center rounded-2xl transition-colors"
            >
              <span className={`h-3.5 w-3.5 rounded-full transition ${filled ? "scale-100 bg-brand" : "scale-50 bg-slate-300"}`} />
            </span>
          );
        })}
      </div>
      {!field && <input
        id={id}
        aria-label={label}
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete={autoComplete}
        maxLength={6}
        value={value}
        disabled={disabled}
        readOnly={busy}
        autoFocus={autoFocus}
        enterKeyHint="done"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          if (busy) return;
          const v = digits(e.target.value);
          onChange(v);
          if (v.length === 6) onDone(v);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
      />}
    </div>
  );
}
