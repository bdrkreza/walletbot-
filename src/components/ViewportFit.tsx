"use client";

import { useEffect } from "react";

/**
 * Keeps the app's screen inside the part of the page the phone keyboard leaves visible.
 *
 * Chrome on Android shrinks the page for the keyboard (interactive-widget=resizes-content in
 * the root layout). Safari on iPhone ignores that: it lays the keyboard over the page and pans
 * the view up, so the chat's text box ended up under the keyboard or the header slid off the
 * top. Here the visible area (window.visualViewport) is written to --vv-top and --vv-height,
 * which the app shell in (app)/layout uses for its top and height. Where the page already
 * resizes, the visible area is the whole page and nothing changes.
 */
export default function ViewportFit() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement.style;
    let frame = 0;

    const apply = () => {
      frame = 0;
      // A pinch zoom also shrinks the visible area: leave the screen as it is then.
      if (Math.abs(vv.scale - 1) > 0.01) {
        root.removeProperty("--vv-top");
        root.removeProperty("--vv-height");
        return;
      }
      root.setProperty("--vv-top", `${Math.max(0, vv.offsetTop)}px`);
      root.setProperty("--vv-height", `${vv.height}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };

    apply();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      root.removeProperty("--vv-top");
      root.removeProperty("--vv-height");
    };
  }, []);

  return null;
}
