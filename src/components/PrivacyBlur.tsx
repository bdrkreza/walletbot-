"use client";

import { useEffect } from "react";

/**
 * Blurs the app while it is away, so the picture of it in the phone's recent apps doesn't show
 * balances and entries, as banking apps do. The phone takes that picture as the app leaves, so
 * the blur goes on at the first sign of leaving: the window losing focus (the recent apps button,
 * the home gesture), or at the latest the page going out of sight. It comes off when the app is
 * back. CSS in globals.css (html[data-away]), on phones only.
 *
 * Not when a field has focus as the window loses it: the phone's date picker, the keyboard's own
 * windows and the like take the focus there, and the screen must stay readable behind them. The
 * page going out of sight still blurs it then.
 *
 * Never left on by mistake: any touch on the screen clears it, since the app is plainly in use.
 */
export default function PrivacyBlur() {
  useEffect(() => {
    const root = document.documentElement;
    const away = () => root.setAttribute("data-away", "");
    const back = () => root.removeAttribute("data-away");

    const onBlur = () => {
      if (document.activeElement?.matches("input, select, textarea, [contenteditable]")) return;
      away();
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? away() : document.hasFocus() && back());

    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", back);
    window.addEventListener("pagehide", away);
    window.addEventListener("pageshow", back);
    window.addEventListener("pointerdown", back, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", back);
      window.removeEventListener("pagehide", away);
      window.removeEventListener("pageshow", back);
      window.removeEventListener("pointerdown", back, true);
      document.removeEventListener("visibilitychange", onVisibility);
      back();
    };
  }, []);

  return null;
}
