"use client";

import { useState } from "react";

/** Two-step delete: first tap asks to confirm, second tap submits. */
export default function DeleteButton({
  id,
  action,
  label,
}: {
  id: string;
  action: (formData: FormData) => void | Promise<void>;
  label: string;
}) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label={label}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-line"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
    );
  }

  return (
    <form action={action} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="min-h-11 rounded-full px-3 text-sm text-muted"
      >
        না
      </button>
      <button
        type="submit"
        className="min-h-11 rounded-full bg-[#c2432b] px-3 text-sm font-semibold text-white"
      >
        মুছুন
      </button>
    </form>
  );
}
