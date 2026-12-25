"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { GOOGLE_CLIENT_ID, loadGis, makeNonce, sheetAllowed } from "@/lib/google-sheet";

/** Google draws its large button 40 px high; grown to the screen's 56 px buttons, so the three line up. */
const GROW = 1.4;

/**
 * Google's "Continue with Google" button (lib/google-sheet): a tap raises Google's account sheet in
 * the app. Until it is drawn, and wherever it can't be (offline, its script blocked), `fallback`
 * shows instead: the app's own button, which goes to Google's page.
 *
 * `onToken` gets Google's ID token and the raw nonce it was made with, for Supabase. A nonce is good
 * for one sign-in, so after a try (`attempt` going up) the button is set up again with a new one.
 */
export default function GoogleSheetButton({
  lang,
  attempt,
  onToken,
  fallback,
  round,
}: {
  lang: "bn" | "en";
  /** Google's round "G" button (its own 40 px), in the middle of a box this many px across, in place of the wide one. */
  round?: number;
  attempt: number;
  onToken: (token: string, nonce: string) => void;
  fallback: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  const latest = useRef(onToken);
  useEffect(() => {
    latest.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let live = true;
    if (!sheetAllowed()) return;
    void (async () => {
      try {
        const [gis, nonce] = await Promise.all([loadGis(), makeNonce()]);
        const el = box.current;
        if (!live || !el) return;
        gis.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: nonce.hashed,
          // Chrome's own account sheet (Android 128+, desktop 125+) instead of a pop-up window.
          use_fedcm_for_button: true,
          context: "signin",
          ux_mode: "popup",
          callback: (res: { credential?: string }) => {
            if (res.credential) latest.current(res.credential, nonce.raw);
          },
        });
        el.replaceChildren();
        const dark = document.documentElement.classList.contains("dark");
        if (round) {
          gis.accounts.id.renderButton(el, { type: "icon", shape: "circle", theme: dark ? "filled_black" : "outline", size: "large", locale: lang });
          setDrawn(true);
          return;
        }
        gis.accounts.id.renderButton(el, {
          type: "standard",
          theme: dark ? "filled_black" : "outline",
          size: "large",
          shape: "pill",
          // "Google এর মাধ্যমে সাইন-ইন করুন": Google's Bangla for "continue with" reads oddly.
          text: "signin_with",
          logo_alignment: "center",
          locale: lang,
          // Google draws it 200 to 400 px wide: as wide as the screen's buttons, within that.
          width: Math.max(200, Math.min(400, Math.round((el.parentElement?.parentElement?.clientWidth ?? 320) / GROW))),
        });
        setDrawn(true);
      } catch {
        // The app's own button stays.
      }
    })();
    return () => {
      live = false;
    };
  }, [lang, attempt, round]);

  return (
    <>
      <div
        className={drawn ? "flex items-center justify-center" : "hidden"}
        style={round ? { width: round, height: round } : { height: 56 }}
      >
        {/* Google's frame is a light page; under the dark theme's `color-scheme: dark` the browser
            fills a frame whose scheme differs with white, a box round the button. Light here matches it.
            The round one is left at Google's own size, in the middle of the disc it sits in: grown
            (scale or zoom), Google never sizes its frame and only a corner of it shows. */}
        <div ref={box} style={{ transform: round ? undefined : `scale(${GROW})`, colorScheme: "light" }} />
      </div>
      {!drawn && fallback}
    </>
  );
}
