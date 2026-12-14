"use client";

import { X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { useBackClose } from "@/lib/use-back-close";
import { addScrim } from "@/lib/status-bar";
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
 * Esc closes the dialog. preventDefault tells the browser the key was handled, so its own close
 * request (useBackClose's CloseWatcher, which also listens for Esc) doesn't close a second time.
 */
function escapeCloses(e: ReactKeyboardEvent<HTMLElement>, onClose: () => void) {
  if (e.key !== "Escape") return;
  e.preventDefault();
  onClose();
}

/**
 * While a dialog is open, the status bar darkens with its backdrop, as Android dims it under a
 * dialog: the backdrop's own colour, laid over the bar's (lib/status-bar).
 */
function useScrim(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    // In the phone frame on a computer the backdrop covers only the frame, not the window's top.
    if (!el || matchMedia("(min-width: 640px)").matches) return;
    return addScrim(getComputedStyle(el).backgroundColor);
  }, [ref]);
}

/** Below this, a touch that moves is still a tap or a small wobble, not a pull. */
const SLOP = 8;

/**
 * Pull a sheet down to close it, as on Android: by its top bar (the handle and the title), or
 * anywhere in it when its list is already scrolled to the top, so a pull further down can mean
 * nothing else. Let go past a third of its height, or with a quick flick, and it slides away;
 * otherwise it springs back. A sideways move is left to whatever scrolls sideways (chips, tabs),
 * and a text box or a slider keeps its own drag. Touch only: on a computer there is the X and Esc.
 */
function useSwipeDown(ref: RefObject<HTMLDivElement | null>, onClose: () => void, grip?: RefObject<HTMLElement | null>) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let start: { x: number; y: number; fromGrip: boolean; atTop: boolean } | null = null;
    let dragging = false;
    let closing = false;
    let pulled = 0;
    let lastY = 0;
    let lastT = 0;
    let speed = 0;

    /** Whether the touch began where nothing between it and the sheet is scrolled down. */
    const atTop = (target: Element) => {
      for (let el: Element | null = target; el && el !== box.parentElement; el = el.parentElement) {
        if (el.scrollTop > 0) return false;
      }
      return true;
    };

    const onStart = (e: TouchEvent) => {
      start = null;
      if (closing || e.touches.length !== 1) return;
      const target = e.target as Element;
      if (target.closest("textarea, input[type=range], [data-no-swipe]")) return;
      const touch = e.touches[0];
      start = {
        x: touch.clientX,
        y: touch.clientY,
        fromGrip: !grip || !!grip.current?.contains(target),
        atTop: atTop(target),
      };
      lastY = touch.clientY;
      lastT = e.timeStamp;
      speed = 0;
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const touch = e.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!dragging) {
        if (Math.abs(dx) > SLOP && Math.abs(dx) > dy) return void (start = null); // sideways
        if (dy < -SLOP) return void (start = null); // up: the list scrolls as usual
        if (dy < SLOP) return;
        // Pulling down inside a list that is not at its top scrolls the list back up instead.
        if (!start.fromGrip && !(start.atTop && box.scrollTop <= 0)) return void (start = null);
        // Too late if the browser has already started scrolling with this touch.
        if (!e.cancelable) return void (start = null);
        dragging = true;
        // The opening animation holds a transform of its own; it would win over the pull.
        box.style.animation = "none";
        box.style.transition = "none";
      }
      e.preventDefault();
      if (e.timeStamp > lastT) speed = (touch.clientY - lastY) / (e.timeStamp - lastT);
      lastY = touch.clientY;
      lastT = e.timeStamp;
      pulled = Math.max(0, dy - SLOP);
      box.style.transform = `translateY(${pulled}px)`;
    };

    const onEnd = () => {
      start = null;
      if (!dragging) return;
      dragging = false;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (pulled > box.offsetHeight / 3 || (speed > 0.6 && pulled > 40)) {
        closing = true;
        const done = () => {
          close();
          // Kept open after all (the screen said no): bring it back into view.
          setTimeout(() => {
            if (!box.isConnected) return;
            closing = false;
            box.style.transition = "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)";
            box.style.transform = "";
          }, 300);
        };
        if (still) return done();
        box.style.transition = "transform 0.2s ease-in";
        box.style.transform = "translateY(110%)";
        setTimeout(done, 200);
      } else {
        box.style.transition = still ? "none" : "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)";
        box.style.transform = "";
      }
    };

    box.addEventListener("touchstart", onStart, { passive: true });
    box.addEventListener("touchmove", onMove, { passive: false });
    box.addEventListener("touchend", onEnd);
    box.addEventListener("touchcancel", onEnd);
    return () => {
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchmove", onMove);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
    };
  }, [ref, grip]);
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
  const box = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  useBackClose(onClose);
  useSwipeDown(box, onClose, grip);
  useScrim(backdrop);
  return (
    <div ref={backdrop} className="absolute inset-0 z-50 flex animate-fade flex-col justify-end bg-slate-900/55 backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => escapeCloses(e, onClose)}
        className={`no-scrollbar relative w-full outline-none animate-sheet overflow-y-auto rounded-t-3xl bg-white shadow-2xl ${tall ? "max-h-[90%]" : "max-h-[85%]"}`}
      >
        <div ref={grip} className="sticky top-0 z-10 border-b border-slate-100 bg-white px-5 pb-3 pt-2.5">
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
        {/* Room under the last button for the phone's navigation bar (edge to edge). A sheet
            whose footer stays pinned to the bottom pads that footer instead (data-sheet-footer). */}
        <div aria-hidden="true" className="sheet-end h-[env(safe-area-inset-bottom)]" />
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
  const backdrop = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  useBackClose(onClose);
  useScrim(backdrop);
  return (
    <div ref={backdrop} className="absolute inset-0 z-50 flex animate-fade items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={(e) => escapeCloses(e, onClose)}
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
  const backdrop = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  useBackClose(onClose);
  useSwipeDown(box, onClose);
  useScrim(backdrop);
  return (
    <div ref={backdrop} className="absolute inset-0 z-50 flex animate-fade flex-col justify-end bg-slate-900/55 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px]">
      <button type="button" aria-label={t("বন্ধ করুন", "Close")} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={(e) => escapeCloses(e, onClose)}
        className="relative w-full animate-sheet rounded-3xl bg-white p-4 shadow-2xl outline-none"
      >
        {children}
      </div>
    </div>
  );
}
