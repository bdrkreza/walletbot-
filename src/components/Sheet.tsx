"use client";

import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useT } from "./LangProvider";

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
}: {
  title: ReactNode;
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
  return (
    <div className="absolute inset-0 z-50 flex animate-fade flex-col justify-end bg-slate-900/55 backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className={`no-scrollbar relative w-full animate-sheet overflow-y-auto rounded-t-3xl bg-white shadow-2xl ${tall ? "max-h-[90%]" : "max-h-[85%]"}`}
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
  return (
    <div className="absolute inset-0 z-50 flex animate-fade items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className={`relative w-full animate-pop rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl ${narrow ? "max-w-xs" : "max-w-sm"}`}
      >
        {children}
      </div>
    </div>
  );
}
