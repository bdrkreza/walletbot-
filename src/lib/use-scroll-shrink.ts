"use client";

import { useEffect, useState } from "react";

/** How far the list must move one way before the button changes, so a small wobble doesn't. */
const STEP = 24;

/**
 * Whether a floating button should be small: true while the screen is being scrolled down,
 * false again on scrolling up or near the top. Android's extended button does this, so its
 * label stops covering what is under it once you are reading on, and comes back when you go
 * back up. Watches the app's scrolling <main>.
 */
export function useScrollShrink() {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main[data-pull]");
    if (!main) return;
    let last = main.scrollTop;
    const onScroll = () => {
      const now = main.scrollTop;
      if (now < STEP) setSmall(false);
      else if (now - last > STEP) setSmall(true);
      else if (last - now > STEP) setSmall(false);
      else return; // Not far enough yet: keep measuring from the same place.
      last = now;
    };
    main.addEventListener("scroll", onScroll, { passive: true });
    return () => main.removeEventListener("scroll", onScroll);
  }, []);
  return small;
}
