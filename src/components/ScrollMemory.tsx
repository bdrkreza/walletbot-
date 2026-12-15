"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** How far down each screen was, by its address, while the app stays open. */
const spots = new Map<string, number>();
/** Long enough for a screen's data to arrive behind its skeleton, short enough to never surprise. */
const TRY_FRAMES = 60;

/**
 * Coming back to a screen finds it where it was left, as tabs do in Android apps: Home scrolled
 * down to an entry, then Analytics, then Home again is still at that entry. The screens scroll
 * inside <main>, which the browser's own scroll memory knows nothing about.
 *
 * A screen whose data is still on its way is too short to scroll back at first: it tries again
 * every frame for about a second, and stops at once if a finger or the wheel moves it first.
 */
export default function ScrollMemory() {
  const pathname = usePathname();

  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main[data-pull]");
    if (!main) return;

    // Only while this screen is the one in the address bar: the old screen's content being swapped
    // out also scrolls <main>, and that must not count as where it was left.
    const save = () => location.pathname === pathname && spots.set(pathname, main.scrollTop);
    main.addEventListener("scroll", save, { passive: true });

    const want = spots.get(pathname) ?? 0;
    let frame = 0;
    let tries = 0;
    const stop = () => cancelAnimationFrame(frame);
    if (want > 0) {
      const step = () => {
        if (main.scrollHeight - main.clientHeight >= want) {
          main.scrollTop = want;
          return;
        }
        if (++tries < TRY_FRAMES) frame = requestAnimationFrame(step);
      };
      step();
      main.addEventListener("touchstart", stop, { passive: true, once: true });
      main.addEventListener("wheel", stop, { passive: true, once: true });
    }

    return () => {
      stop();
      main.removeEventListener("scroll", save);
      main.removeEventListener("touchstart", stop);
      main.removeEventListener("wheel", stop);
    };
  }, [pathname]);

  return null;
}
