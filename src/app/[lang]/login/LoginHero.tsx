"use client";

import type { CSSProperties } from "react";
import { useT } from "@/components/LangProvider";
import SoftRing, { type RingState } from "./SoftRing";

/**
 * Where each chip sits round the wallet while nothing happens (px from the disc's centre, on a
 * 342 × 262 stage), and where it goes on the circle once the account opens (degrees, clockwise
 * from the top: each keeps near its own side, so none crosses another on the way).
 */
const CHIPS = [
  { bn: "খাবার", en: "Food", color: "#f97316", x: -111, y: -94, a: 324 },
  { bn: "বাজার", en: "Groceries", color: "#3b82f6", x: 97, y: -78, a: 36 },
  { bn: "যাতায়াত", en: "Transport", color: "#8b5cf6", x: -127, y: 30, a: 252 },
  { bn: "বেতন", en: "Salary", color: "#10b981", x: 119, y: 50, a: 108 },
  { bn: "বিল", en: "Bills", color: "#e11d48", x: 5, y: 110, a: 180 },
];

/**
 * The first screen's picture: the wallet in its ring with a few of the app's categories floating
 * round it. It shows logging in as the ring does (SoftRing: an arc turning while the account is
 * checked); when it opens, the chips gather onto a circle round the wallet and go round it, each
 * staying upright, until Home is on the screen. Reduced motion: they gather without turning.
 *
 * Drawn at 342 × 262 and scaled down on a short or narrow phone (globals.css, .login-hero), so
 * the number field and the other ways in still fit under it.
 */
export default function LoginHero({ state, shake, onShaken }: { state: RingState; shake?: boolean; onShaken?: () => void }) {
  const t = useT();
  return (
    <div className="login-hero" data-state={state} aria-hidden="true">
      <div className="login-hero-stage">
        <div className="login-hero-ring">
          <SoftRing state={state} size={156} shake={shake} onShaken={onShaken} />
        </div>
        <div className="login-hero-orbit">
          {CHIPS.map((c) => (
            <span
              key={c.en}
              className="login-chip-place"
              style={{ "--ix": `${c.x}px`, "--iy": `${c.y}px`, "--a": `${c.a}deg` } as CSSProperties}
            >
              <span className="login-chip soft-up">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                {t(c.bn, c.en)}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
