"use client";

import { useT } from "@/components/LangProvider";
import LoginHero from "./LoginHero";

/**
 * What the PIN and password steps show once a try has gone off to be checked: the first screen's
 * picture, its ring turning and filling while it waits; when the account opens the ring closes
 * with a check, the chips gather round it and turn, and the person is greeted by name until Home
 * is on the screen. A slow network is said
 * after a few seconds, so the wait is never silent. (The first screen's own picture does this in
 * place: Google and the fingerprint wait there.)
 *
 * It covers the whole login screen (its parent `<main>` is the positioned box), so nothing can
 * be tapped twice while it waits.
 */
export default function LoginWait({ stage, slow, name }: { stage: "wait" | "done"; slow: boolean; name: string }) {
  return (
    <div role="status" aria-live="polite" className="login-wait absolute inset-0 z-30 flex animate-fade flex-col items-center justify-center gap-8 px-6 text-center">
      <LoginHero state={stage} />
      <WaitWords stage={stage} slow={slow} name={name} />
    </div>
  );
}

/** "Checking…" (and, after a while, that the network is slow), then the welcome. */
export function WaitWords({ stage, slow, name }: { stage: "wait" | "done"; slow: boolean; name: string }) {
  const t = useT();
  return stage === "done" ? (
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
  );
}
