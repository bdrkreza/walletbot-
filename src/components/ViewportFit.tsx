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
 *
 * It also marks <html data-keyboard> while an on-screen keyboard is up, so the AI chat can hide
 * the nav for it (globals.css) and bring the nav back when the keyboard goes. Focus alone can't
 * tell: on Android, closing the keyboard with Back leaves the cursor in the text box. A keyboard
 * is taken to be up when the visible area is well short of the tallest it has been at this
 * width; the browser's address bar sliding away moves it far less than that.
 *
 * When the keyboard comes up the screen glides up to sit on it (--vv-ease) instead of jumping
 * there in one frame. When it goes, the screen grows back at once: gliding then would leave an
 * empty strip at the bottom for a moment.
 */
const KEYBOARD_MIN = 150;
export default function ViewportFit() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement.style;
    let frame = 0;
    let width = 0;
    let tallest = 0;
    let last = 0;

    const apply = () => {
      frame = 0;
      // A pinch zoom also shrinks the visible area: leave the screen as it is then.
      if (Math.abs(vv.scale - 1) > 0.01) {
        root.removeProperty("--vv-top");
        root.removeProperty("--vv-height");
        return;
      }
      root.setProperty("--vv-ease", last && vv.height < last - 1 ? "220ms" : "0ms");
      last = vv.height;
      root.setProperty("--vv-top", `${Math.max(0, vv.offsetTop)}px`);
      root.setProperty("--vv-height", `${vv.height}px`);
      // Turning the phone starts the measure again.
      if (Math.round(vv.width) !== width) {
        width = Math.round(vv.width);
        tallest = vv.height;
      } else {
        tallest = Math.max(tallest, vv.height);
      }
      document.documentElement.toggleAttribute("data-keyboard", tallest - vv.height > KEYBOARD_MIN);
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
      root.removeProperty("--vv-ease");
      document.documentElement.removeAttribute("data-keyboard");
    };
  }, []);

  return null;
}
