"use client";

import { useStableRouter } from "./stable-router";
import { useLayoutEffect, useRef, type MouseEvent, type RefObject, type TouchEvent } from "react";

/**
 * The side the next period slides in from (1: the right, for the one after; -1: the left), set
 * by a swipe or an arrow just before the address changes. Read once by the next period's screen
 * as it appears (its page gives each period its own component, by key).
 */
let enterFrom = 0;

const EASE = "cubic-bezier(0.2, 0, 0, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Swipe sideways to turn a screen that shows one period (a month on the calendar, a year), as
 * Android's calendars do: the card follows the finger, and past a quarter of its width (or on a
 * quick flick) it slides away and the next one slides in from the other side. Left is the period
 * after, right the one before. Where there is none (`hrefFor` gives null, as for next month), the
 * card only gives a little and comes back. Periods replace each other in history, so back still
 * leaves the screen in one step. Keep the screen's arrows for those who can't swipe; they call
 * `turn` for the same slide.
 *
 * `card` is what moves; spread `bind` on what takes the touches (the whole screen, usually), and
 * give the card `touch-pan-y` so the page still scrolls up and down.
 */
export function usePeriodSwipe(card: RefObject<HTMLElement | null>, hrefFor: (step: 1 | -1) => string | null) {
  const router = useStableRouter();
  const drag = useRef<{ x: number; y: number; t: number; dx: number; side: boolean | null } | null>(null);
  const swiped = useRef(false);

  useLayoutEffect(() => {
    const from = enterFrom;
    enterFrom = 0;
    if (!from || !card.current || still()) return;
    card.current.animate([{ transform: `translateX(${from * 35}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 240, easing: EASE });
  }, [card]);

  function onTouchStart(e: TouchEvent) {
    swiped.current = false;
    if (e.touches.length !== 1) return void (drag.current = null);
    const p = e.touches[0];
    drag.current = { x: p.clientX, y: p.clientY, t: e.timeStamp, dx: 0, side: null };
  }

  function onTouchMove(e: TouchEvent) {
    const d = drag.current;
    const el = card.current;
    if (!d || !el) return;
    const p = e.touches[0];
    const dx = p.clientX - d.x;
    if (d.side === null) {
      if (Math.abs(dx) < 8 && Math.abs(p.clientY - d.y) < 8) return;
      d.side = Math.abs(dx) > Math.abs(p.clientY - d.y);
    }
    if (!d.side) return;
    swiped.current = true;
    // Nothing that way: the card only gives a little, then holds.
    d.dx = hrefFor(dx < 0 ? 1 : -1) ? dx : dx * 0.25;
    el.style.transition = "none";
    el.style.transform = `translateX(${d.dx}px)`;
    el.style.opacity = String(1 - Math.min(0.4, Math.abs(d.dx) / el.offsetWidth));
  }

  function onTouchEnd(e: TouchEvent) {
    const d = drag.current;
    const el = card.current;
    drag.current = null;
    if (!d?.side || !el) return;
    const speed = d.dx / Math.max(1, e.timeStamp - d.t);
    const step = d.dx < 0 ? 1 : -1;
    const far = Math.abs(d.dx) > el.offsetWidth / 4 || (Math.abs(d.dx) > 30 && Math.abs(speed) > 0.4);
    if (!far || !hrefFor(step)) {
      el.style.transition = `transform 200ms ${EASE}, opacity 200ms ${EASE}`;
      el.style.transform = "";
      el.style.opacity = "";
      return;
    }
    turn(step, d.dx);
  }

  /** Slides this period away and asks for the next; it slides in once it has arrived. */
  function turn(step: 1 | -1, from = 0) {
    const href = hrefFor(step);
    if (!href) return;
    const el = card.current;
    enterFrom = step;
    if (el && !still()) {
      el.style.transition = "";
      el.style.transform = "";
      el.style.opacity = "";
      const out = el.animate(
        [{ transform: `translateX(${from}px)`, opacity: 1 - Math.min(0.4, Math.abs(from) / el.offsetWidth) }, { transform: `translateX(${-step * 35}%)`, opacity: 0 }],
        { duration: 180, easing: EASE, fill: "forwards" },
      );
      // No answer (offline, say): this one comes back rather than leaving an empty space.
      setTimeout(() => {
        if (el.isConnected) {
          out.cancel();
          enterFrom = 0;
        }
      }, 4000);
    }
    router.replace(href, { scroll: false });
  }

  /** For the arrows: an ordinary click slides as a swipe does; a new tab or window is left alone. */
  function arrow(step: 1 | -1) {
    return (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      turn(step);
    };
  }

  return {
    arrow,
    bind: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
      // A swipe that started on something pressable (a day, a bar) doesn't press it as well.
      onClickCapture: (e: MouseEvent) => {
        if (swiped.current) {
          e.preventDefault();
          e.stopPropagation();
          swiped.current = false;
        }
      },
    },
  };
}
