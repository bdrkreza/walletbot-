"use client";

import { useEffect, useState } from "react";
import { addScrim, SPLASH } from "@/lib/status-bar";

/** From the time the page started loading, how long the splash shows at least, so it doesn't flash. */
const AT_LEAST_MS = 700;
const FADE_MS = 250;

/**
 * Opening the installed app, Android first shows its own splash (the manifest's background and
 * the icon in a circle), which can't move. This takes over in the same place, the same icon on the
 * same background (SPLASH, light in both themes as the manifest's is), with a ring turning around it
 * while the app gets ready, then fades out to the app in its own theme.
 * Installed app only (.app-splash in globals.css), and once: the layout stays as pages change.
 */
export default function AppSplash() {
  const [phase, setPhase] = useState<"on" | "fading" | "off">("on");

  useEffect(() => {
    const wait = Math.max(0, AT_LEAST_MS - performance.now());
    // The status bar stays the splash's colour while it shows (the theme script set it so before
    // the first paint), then takes the screen's as the splash starts to fade.
    const bar = matchMedia("(display-mode: standalone)").matches ? addScrim(SPLASH) : () => {};
    const fade = setTimeout(() => {
      bar();
      setPhase("fading");
    }, wait);
    const gone = setTimeout(() => setPhase("off"), wait + FADE_MS);
    return () => {
      bar();
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, []);

  if (phase === "off") return null;
  return (
    <div aria-hidden="true" className={`app-splash ${phase === "fading" ? "app-splash-out" : ""}`}>
      <div className="relative flex h-60 w-60 items-center justify-center">
        <svg className="app-splash-ring absolute -inset-4" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="48" fill="none" stroke="#d1fae5" strokeWidth="2" />
          <circle cx="50" cy="50" r="48" fill="none" stroke="#12805a" strokeWidth="2" strokeLinecap="round" strokeDasharray="70 232" />
        </svg>
        {/* The app icon as Android crops it: the drawing of scripts/make-icons.mjs, its middle 88%. */}
        <svg viewBox="6 6 88 88" className="h-60 w-60 rounded-full">
          <defs>
            <linearGradient id="app-splash-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#064e3b" />
              <stop offset="1" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#app-splash-g)" />
          {/* The wallet of the icon (lucide's "wallet"), at the icon's own size and place. */}
          <g transform="translate(17.6 17.6) scale(2.7)" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
            <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
          </g>
        </svg>
      </div>
    </div>
  );
}
