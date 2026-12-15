"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { haptic } from "@/lib/haptic";
import { useT } from "./LangProvider";

/** Below this, a touch that moves is still a tap or a scroll starting. */
const SLOP = 8;
/** How long a finger rests on the row before it counts as press and hold. */
const HOLD_MS = 500;

/**
 * A list row that can be pushed sideways, as in Android mail apps: to the right to edit it
 * (green), to the left to delete it (red). Past the mark it ticks under the finger; let go there
 * and it springs back and does it. Short of the mark, it only springs back.
 * Press and hold (or right-click) opens the row's menu, as a long press does in Android apps.
 *
 * Touch only, and an extra: the row's own menu still does both, for a mouse, a keyboard and a
 * screen reader. Deleting still asks first (the screen's onDelete), so a slip of the thumb
 * loses nothing. Up and down stays the list's scroll.
 */
export default function SwipeRow({
  children,
  onEdit,
  onDelete,
  onLongPress,
  className = "",
  outerClassName = "",
}: {
  children: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Press and hold, or a right-click: usually opens the row's own menu. */
  onLongPress?: () => void;
  /** Layout of the row's content (it is the row's own flex box). */
  className?: string;
  /** The box around it, which clips the colour behind: a card's rounded corners and shadow go here. */
  outerClassName?: string;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<"edit" | "delete" | null>(null);
  const [armed, setArmed] = useState(false);
  const act = useEffectEvent((which: "edit" | "delete") => (which === "edit" ? onEdit?.() : onDelete?.()));
  const can = useEffectEvent((which: "edit" | "delete") => (which === "edit" ? !!onEdit : !!onDelete));
  const press = useEffectEvent(() => onLongPress?.());
  const holds = !!onLongPress;

  useEffect(() => {
    const row = box.current;
    const face = front.current;
    if (!row || !face) return;
    let start: { x: number; y: number } | null = null;
    let dragging = false;
    let shown: "edit" | "delete" | null = null;
    let past = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    /** The finger held still long enough: the menu is open, and this touch does nothing more. */
    let held = false;
    const stopTimer = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };

    const settle = () => {
      face.style.transition = "transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)";
      face.style.transform = "";
      const clear = () => {
        face.style.background = "";
        face.style.transition = "";
        setSide(null);
        setArmed(false);
      };
      face.addEventListener("transitionend", clear, { once: true });
      // In case no transition runs (reduced motion, nothing moved).
      setTimeout(clear, 300);
    };

    const onStart = (e: TouchEvent) => {
      start = null;
      held = false;
      stopTimer();
      if (e.touches.length !== 1) return;
      if ((e.target as Element).closest("[role=menu], input, textarea, select")) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      if (holds) {
        timer = setTimeout(() => {
          timer = null;
          held = true;
          start = null;
          haptic("hold");
          press();
        }, HOLD_MS);
      }
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      // Moving is a scroll or a push, not a hold.
      if (Math.abs(dx) > SLOP || Math.abs(dy) > SLOP) stopTimer();
      if (!dragging) {
        if (Math.abs(dy) > SLOP && Math.abs(dy) >= Math.abs(dx)) return void (start = null); // a scroll
        if (Math.abs(dx) < SLOP) return;
        if (!can(dx > 0 ? "edit" : "delete") || !e.cancelable) return void (start = null);
        dragging = true;
        face.style.transition = "none";
        // The row's face covers the colour behind it only while it moves.
        face.style.background = "var(--card)";
      }
      e.preventDefault();
      const width = row.offsetWidth;
      const raw = dx - Math.sign(dx) * SLOP;
      // Stays with the finger up to half the row, then gives less and less.
      const half = width / 2;
      const x = Math.abs(raw) <= half ? raw : Math.sign(raw) * (half + (Math.abs(raw) - half) * 0.25);
      face.style.transform = `translateX(${x}px)`;
      const which = x > 0 ? "edit" : "delete";
      if (which !== shown) {
        shown = which;
        setSide(which);
      }
      const nowPast = can(which) && Math.abs(x) >= Math.min(110, width * 0.35);
      if (nowPast !== past) {
        past = nowPast;
        setArmed(nowPast);
        if (nowPast) haptic("tap");
      }
    };

    const onEnd = (e: TouchEvent) => {
      start = null;
      stopTimer();
      if (held) {
        held = false;
        // The finger lifting after a hold is not a tap: it would land on the menu's backdrop and
        // close the menu it just opened.
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (!dragging) return;
      dragging = false;
      const which = shown;
      const go = past;
      shown = null;
      past = false;
      settle();
      if (go && which) act(which);
    };

    // The browser's own long-press menu (and the right-click one) gives way to the row's. A touch
    // has opened it already by then; a mouse opens it here.
    const onContext = (e: MouseEvent) => {
      if (!holds || (e.target as Element).closest("[role=menu], input, textarea, select")) return;
      e.preventDefault();
      if (!held && !timer && e.button === 2) press();
    };

    row.addEventListener("touchstart", onStart, { passive: true });
    row.addEventListener("touchmove", onMove, { passive: false });
    row.addEventListener("touchend", onEnd);
    row.addEventListener("touchcancel", onEnd);
    row.addEventListener("contextmenu", onContext);
    return () => {
      stopTimer();
      row.removeEventListener("contextmenu", onContext);
      row.removeEventListener("touchstart", onStart);
      row.removeEventListener("touchmove", onMove);
      row.removeEventListener("touchend", onEnd);
      row.removeEventListener("touchcancel", onEnd);
    };
  }, [holds]);

  return (
    // A row that can be held: no text selection or the phone's callout under the finger.
    <div ref={box} className={`relative touch-pan-y overflow-hidden ${holds ? "select-none [-webkit-touch-callout:none]" : ""} ${outerClassName}`}>
      {side && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center gap-1.5 px-4 text-xs font-bold text-white transition-colors ${
            side === "edit" ? `justify-start ${armed ? "bg-emerald-600" : "bg-emerald-400"}` : `justify-end ${armed ? "bg-rose-600" : "bg-rose-400"}`
          }`}
        >
          {side === "edit" ? <Pencil className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
          {side === "edit" ? t("এডিট", "Edit") : t("মুছুন", "Delete")}
        </div>
      )}
      <div ref={front} className={`relative ${className}`}>
        {children}
      </div>
    </div>
  );
}
