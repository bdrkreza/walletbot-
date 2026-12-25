"use client";

import { Check, Wallet } from "lucide-react";

export type RingState = "idle" | "wait" | "done";

/**
 * The login screen's picture: the wallet pressed into a raised disc. It is also how logging in
 * shows: while the account is checked a green arc turns and fills round it ("wait"), and
 * once it opens the arc closes into a full ring and a check takes the wallet's place ("done"). A
 * failed try shakes it (`shake`) and the arc fades away. With reduced motion asked for, nothing
 * turns: the ring is simply full while it waits (globals.css, .soft-ring).
 *
 * Sized by `size` px, or else by the room the screen has (.soft-ring-fit), so the first screen's
 * buttons fit on a short phone.
 */
export default function SoftRing({
  state = "idle",
  size,
  shake,
  onShaken,
}: {
  state?: RingState;
  size?: number;
  shake?: boolean;
  onShaken?: () => void;
}) {
  return (
    <div
      aria-hidden="true"
      data-state={state}
      onAnimationEnd={(e) => e.target === e.currentTarget && onShaken?.()}
      style={size ? { width: size } : undefined}
      className={`soft-ring soft-up-lg relative flex aspect-square items-center justify-center rounded-full ${size ? "" : "soft-ring-fit"} ${shake ? "login-shake" : ""}`}
    >
      <span className="soft-ring-turn absolute inset-0">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
          <circle cx="90" cy="90" r="86" fill="none" strokeWidth="6" strokeLinecap="round" className="soft-ring-arc" />
        </svg>
      </span>
      <div className="soft-in relative flex h-[58%] w-[58%] items-center justify-center rounded-full">
        <Wallet className="soft-ring-wallet h-[46%] w-[46%] text-brand" strokeWidth={1.8} />
        <span className="soft-ring-check absolute inset-[14%] flex items-center justify-center rounded-full bg-brand text-white">
          <Check className="h-1/2 w-1/2" strokeWidth={3} />
        </span>
      </div>
    </div>
  );
}
