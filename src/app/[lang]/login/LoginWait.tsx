"use client";

import { Check } from "lucide-react";
import type { CSSProperties } from "react";
import AppLogo from "@/components/AppLogo";
import { useT } from "@/components/LangProvider";

/**
 * What the login screen shows once the password has gone off to be checked: the wallet from the
 * first screen in the middle, with three orbits turning round it, each carrying a kind of
 * spending's colour (food, groceries, bills, as the first screen's chips). When the account
 * opens, a check appears on the wallet and it greets the person by name, the orbits still turning
 * until Home is on the screen, so the wait always shows it is moving. A slow network is said after a few seconds, so the wait is never silent.
 *
 * It covers the whole login screen (its parent `<main>` is the positioned box), so nothing can
 * be tapped twice while it waits. With reduced motion asked for, nothing turns (globals.css).
 */
export default function LoginWait({ stage, slow, name }: { stage: "wait" | "done"; slow: boolean; name: string }) {
  const t = useT();
  const orbits: [number, string, string, boolean][] = [
    [210, "9s", "#257de0", false],
    [160, "6s", "#f47230", true],
    [116, "4s", "#e11d48", false],
  ];
  return (
    <div role="status" aria-live="polite" data-stage={stage} className="login-wait absolute inset-0 z-30 flex animate-fade flex-col items-center justify-center gap-7 px-6 text-center">
      <div className="grid h-55 w-55 place-items-center" aria-hidden="true">
        <div className="login-orbits grid place-items-center [grid-area:1/1]">
          {orbits.map(([d, time, color, back]) => (
            <span
              key={d}
              className={`login-orbit ${back ? "rev" : ""}`}
              style={{ width: d, height: d, "--t": time } as CSSProperties}
            >
              <i style={{ background: color }} />
            </span>
          ))}
        </div>
        <div className="login-wait-logo relative flex h-23 w-23 items-center justify-center rounded-[1.6rem] bg-brand shadow-[0_16px_34px_rgba(18,128,90,0.3)] [grid-area:1/1]">
          <AppLogo size={46} />
          <span className="login-wait-badge absolute -right-2.5 -bottom-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white">
            <span className="flex h-7.5 w-7.5 items-center justify-center rounded-full bg-[#f59e0b] text-white">
              <Check className="h-4 w-4" strokeWidth={3.2} />
            </span>
          </span>
        </div>
      </div>

      {stage === "done" ? (
        <div key="done" className="animate-fade">
          <p className="text-[22px] font-bold">{name ? t(`স্বাগতম, ${name}`, `Welcome, ${name}`) : t("স্বাগতম", "Welcome")}</p>
          <p className="mt-1 text-sm text-muted">{t("আপনার হিসাব খুলছে…", "Opening your wallet…")}</p>
        </div>
      ) : (
        <div key="wait">
          <p className="text-[22px] font-bold">{t("যাচাই হচ্ছে…", "Checking…")}</p>
          <p className="mt-1 min-h-5 text-sm text-muted">
            {slow ? t("নেটওয়ার্ক ধীর মনে হচ্ছে, একটু অপেক্ষা করুন", "The network seems slow, please wait") : t("এক মুহূর্ত", "Just a moment")}
          </p>
        </div>
      )}
    </div>
  );
}
