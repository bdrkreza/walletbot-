"use client";

import { useEffect, useState } from "react";

/** How far from the top the screen must be before the button folds, so a small wobble doesn't. */
const STEP = 24;

/**
 * Whether a floating button should be small: true once the screen has been scrolled away from
 * its top, whichever way it is moving, and false again back at the top. Its label then stays out
 * of the way while you read and scroll, and shows in full where the screen starts. Watches the
 * app's scrolling <main>.
 */
export function useScrollShrink() {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main[data-pull]");
    if (!main) return;
    const onScroll = () => setSmall(main.scrollTop >= STEP);
    // The first look in the next frame, when the screen is laid out anyway: read at once, as the
    // screen comes in, it made the phone lay out the whole of it there and then (some 90 ms on
    // Home on a slow phone, on every visit).
    const first = requestAnimationFrame(onScroll);
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      main.removeEventListener("scroll", onScroll);
    };
  }, []);
  return small;
}
