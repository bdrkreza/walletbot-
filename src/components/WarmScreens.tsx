"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { notKept, rememberHanded } from "@/lib/remembered-screens";

/** The screens /api/warm can hand over (its list is WARM_SCREENS, app/[lang]/(app)/screen-data). */
const SCREENS = ["dues", "balance", "budget", "calendar", "year", "dashboard", "goals", "emi", "recurring", "events", "worth", "bills", "categories", "chat", "voice", "split", "zakat", "prices", "deposits", "challenges", "shopping", "tax", "remittance", "family", "warranty", "wishlist", "power", "trip", "shops"] as const;
/**
 * Screens fetched ahead (their shell: the frame and the kept view's place) on every app open,
 * whether or not a button to them is on screen, so tapping one switches at once even on a slow
 * network. The ones the bottom bar shows are fetched by their links already; these are the rest.
 */
const AHEAD = ["/", "/chat", "/voice", "/dashboard", "/budget", "/account", "/balance", "/dues", "/calendar", "/year", "/goals", "/search", "/notes", "/emi", "/split", "/recurring", "/categories", "/events", "/zakat", "/bills", "/worth", "/prices", "/deposits", "/challenges", "/shopping", "/tax", "/remittance", "/family", "/warranty", "/wishlist", "/power", "/trip", "/shops"];
/** Once per visit and account: the screens are kept from then on, as each is shown. */
const ASKED_KEY = "walletbot:warmed";

/**
 * After login (and on any visit with screens not kept yet, say after logout wiped them), quietly
 * asks for the main screens the phone hasn't kept, once the app is idle, so even the first visit
 * to one opens at once on its figures (lib/remembered-screens) instead of a loading shape.
 */
export default function WarmScreens() {
  const router = useRouter();
  useEffect(() => {
    // A little after opening, when idle, one at a time as the browser finds room.
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1));
    const timer = window.setTimeout(
      () =>
        idle(() => {
          if (!navigator.onLine) return;
          for (const href of AHEAD) router.prefetch(href);
        }),
      2500,
    );
    return () => window.clearTimeout(timer);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (cancelled || !navigator.onLine) return;
      let owner: string | null = null;
      try {
        owner = localStorage.getItem("walletbot:me");
        if (!owner || sessionStorage.getItem(ASKED_KEY) === owner) return;
      } catch {
        return;
      }
      const missing = notKept(SCREENS);
      try {
        sessionStorage.setItem(ASKED_KEY, owner);
      } catch {
        // Asked again next time: no harm.
      }
      if (missing.length === 0) return;
      try {
        const res = await fetch(`/api/warm?s=${missing.join(",")}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const body = (await res.json()) as { owner?: string; screens?: Record<string, unknown> };
        if (body.owner && body.screens) rememberHanded(body.owner, body.screens);
      } catch {
        // No answer: each screen loads as usual when opened.
      }
    };
    // After the first screen is drawn and settled, so this never competes with it.
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1));
    const timer = window.setTimeout(() => idle(() => void run()), 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
  return null;
}
