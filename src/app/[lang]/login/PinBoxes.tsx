"use client";

import { useState } from "react";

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
}: {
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
  const [focused, setFocused] = useState(false);
  return (
    <div className={`relative ${shaking ? "login-shake" : ""}`} onAnimationEnd={onShaken}>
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
      <input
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
          const v = e.target.value
            .replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6))
            .replace(/\D/g, "")
            .slice(0, 6);
          onChange(v);
          if (v.length === 6) onDone(v);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
      />
    </div>
  );
}
