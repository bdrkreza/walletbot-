"use client";

import { useEffect } from "react";

/** What answers a press with a ripple: anything that can be pressed. */
const PRESSABLE = 'button, a[href], label, summary, [role="button"], [role="menuitem"], [role="tab"], [role="radio"], [role="switch"], [role="option"]';
/** Hold this long before a touch shows a ripple, so a list that starts scrolling doesn't flash. */
const WAIT_MS = 70;
/** A ripple stays at least this long, so even a quick tap is seen. */
const AT_LEAST_MS = 180;

/**
 * Android's touch ripple on everything that can be pressed, from one place instead of a class on
 * each button: a faint circle grows from the finger and fades when it lifts. Touch only (a mouse
 * has hover). It is drawn in a layer of its own over the element, shaped to its rounded corners,
 * so neither React's DOM nor any button's layout changes.
 *
 * Left out: the dark backdrop behind a sheet (a button that covers the screen), the hold-to-talk
 * mic (it has its own pressed look), typing in a field, disabled buttons, anything with data-no-ripple, and phones
 * set to reduce motion. Scrolling instead of tapping cancels it.
 */
export default function TouchRipple() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let current: { layer: HTMLDivElement; since: number; timer: number; shown: boolean; x: number; y: number } | null = null;

    const show = (layer: HTMLDivElement) => {
      document.body.appendChild(layer);
      // One frame at scale(0) first, so the growth animates.
      requestAnimationFrame(() => layer.classList.add("grow"));
    };

    const release = (cancel: boolean) => {
      const press = current;
      current = null;
      if (!press) return;
      clearTimeout(press.timer);
      if (cancel) {
        press.layer.remove();
        return;
      }
      if (!press.shown) show(press.layer);
      const wait = Math.max(0, AT_LEAST_MS - (performance.now() - press.since));
      setTimeout(() => {
        press.layer.classList.add("gone");
        setTimeout(() => press.layer.remove(), 260);
      }, wait);
    };

    const onDown = (e: PointerEvent) => {
      release(true);
      if (e.pointerType === "mouse" || !e.isPrimary) return;
      const target = e.target as Element | null;
      // Typing into a box inside a label (a form field) is not pressing the label.
      if (target?.closest('textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"])')) return;
      const el = target?.closest<HTMLElement>(PRESSABLE);
      if (!el || el.closest("[data-no-ripple], .mic-btn")) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return;
      // A sheet's backdrop is a button the size of the screen: tapping it closes, not presses.
      if (box.width >= innerWidth - 1 && box.height >= innerHeight * 0.6) return;

      const style = getComputedStyle(el);
      const layer = document.createElement("div");
      layer.className = "touch-ripple";
      layer.setAttribute("aria-hidden", "true");
      Object.assign(layer.style, {
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        borderRadius: style.borderRadius,
        color: style.color,
      });
      // Big enough from the finger to reach the farthest corner.
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const r = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
      const wave = document.createElement("span");
      Object.assign(wave.style, { left: `${x - r}px`, top: `${y - r}px`, width: `${r * 2}px`, height: `${r * 2}px` });
      layer.appendChild(wave);

      const press = { layer, since: performance.now(), shown: false, timer: 0, x: e.clientX, y: e.clientY };
      press.timer = window.setTimeout(() => {
        press.shown = true;
        show(layer);
      }, WAIT_MS);
      current = press;
    };

    const onUp = () => release(false);
    // The finger moved off the spot: a drag (a row pushed sideways, a pull to refresh), not a press.
    const onMove = (e: PointerEvent) => {
      if (current && Math.hypot(e.clientX - current.x, e.clientY - current.y) > 10) release(true);
    };
    // The browser took the touch for scrolling, or the finger slid off: no press.
    const onCancel = () => release(true);

    document.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointercancel", onCancel, { passive: true });
    window.addEventListener("scroll", onCancel, { passive: true, capture: true });
    return () => {
      release(true);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("scroll", onCancel, { capture: true });
    };
  }, []);

  return null;
}
