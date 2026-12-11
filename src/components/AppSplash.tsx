"use client";

import { useEffect, useState } from "react";

/** From the time the page started loading, how long the splash shows at least, so it doesn't flash. */
const AT_LEAST_MS = 700;
const FADE_MS = 250;

/**
 * Opening the installed app, Android first shows its own splash (the manifest's background and
 * the icon in a circle), which can't move. This takes over in the same place, the same icon on the
 * same background, with a ring turning around it while the app gets ready, then fades out.
 * Installed app only (.app-splash in globals.css), and once: the layout stays as pages change.
 */
export default function AppSplash() {
  const [phase, setPhase] = useState<"on" | "fading" | "off">("on");

  useEffect(() => {
    const wait = Math.max(0, AT_LEAST_MS - performance.now());
    const fade = setTimeout(() => setPhase("fading"), wait);
    const gone = setTimeout(() => setPhase("off"), wait + FADE_MS);
    return () => {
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
          <path d="M24 38l34-9v9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="22" y="38" width="56" height="38" rx="9" fill="#fff" />
          <g stroke="#12805a" strokeWidth="4.5" strokeLinecap="round">
            <path d="M36 52v10" />
            <path d="M44 47v20" />
            <path d="M52 50v14" />
            <path d="M60 54v6" />
          </g>
        </svg>
      </div>
    </div>
  );
}
