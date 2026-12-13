"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { useT } from "./LangProvider";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard focus for a dialog: moves into it when it opens (unless a field in it already took
 * focus with autoFocus), stays inside it on Tab and Shift+Tab, and goes back to what had it
 * (the button that opened it) when it closes. Screen-reader and keyboard users then work in
 * the dialog, not in the page behind it.
 */
function useDialogFocus(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const opener = document.activeElement as HTMLElement | null;
    if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    box.addEventListener("keydown", onKey);
    return () => {
      box.removeEventListener("keydown", onKey);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [ref]);
}

/**
 * Bottom sheet over the app shell, as in the design. Positioned against the shell
 * (the nearest positioned ancestor), so on desktop it stays inside the phone frame.
 */
export function Sheet({
  title,
  onClose,
  children,
  tall = true,
  overlay,
  header,
  rise = false,
}: {
  title: ReactNode;
  /** A short rise instead of the full slide, for a sheet that opens the keyboard at once. */
  rise?: boolean;
  /** Replaces the title row; the title is then kept only for screen readers. */
  header?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
  /** Another sheet opened from this one, shown over it rather than inside its scroll area. */
  overlay?: ReactNode;
}) {
  const t = useT();
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  return (
    <div className="absolute inset-0 z-50 flex animate-fade flex-col justify-end bg-slate-900/55 backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className={`no-scrollbar relative w-full outline-none ${rise ? "animate-rise" : "animate-sheet"} overflow-y-auto rounded-t-3xl bg-white shadow-2xl ${tall ? "max-h-[90%]" : "max-h-[85%]"}`}
      >
        <div className="sticky top-0 z-10 border-b border-slate-100 bg-white px-5 pb-3 pt-2.5">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-200" aria-hidden="true" />
          {header ? (
            <>
              <h3 id={titleId} className="sr-only">
                {title}
              </h3>
              {header}
            </>
          ) : (
          <div className="flex items-center justify-between gap-2">
            <h3 id={titleId} className="text-base font-bold text-slate-900">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("বন্ধ করুন", "Close")}
              className="rounded-xl bg-slate-100 p-1.5 text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          )}
        </div>
        {children}
      </div>
      {overlay}
    </div>
  );
}

/** Centered dialog (alerts, confirmations). */
export function Modal({
  onClose,
  children,
  label,
  narrow = false,
}: {
  onClose: () => void;
  children: ReactNode;
  label: string;
  narrow?: boolean;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  return (
    <div className="absolute inset-0 z-50 flex animate-fade items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className={`relative w-full animate-pop outline-none rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl ${narrow ? "max-w-xs" : "max-w-sm"}`}
      >
        {children}
      </div>
    </div>
  );
}

/** A card floating just above the bottom edge, for a few quick actions (as when a folder is held). */
export function FloatCard({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  return (
    <div className="absolute inset-0 z-50 flex animate-fade flex-col justify-end bg-slate-900/55 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="relative w-full animate-sheet rounded-3xl bg-white p-4 shadow-2xl outline-none"
      >
        {children}
      </div>
    </div>
  );
}
