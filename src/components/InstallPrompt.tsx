"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/LangProvider";
import { promptInstall, useInstall } from "@/lib/install";

const DISMISSED_KEY = "walletbot:install-dismissed";
/** After "Later", ask again only after this long. Account > Install app works any time. */
const QUIET_MS = 14 * 24 * 60 * 60 * 1000;

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return at > 0 && Date.now() - at < QUIET_MS;
  } catch {
    return false;
  }
}

/** When the app is opened in a browser and not installed, offers to install it. */
export default function InstallPrompt() {
  const t = useT();
  const { installed, canPrompt, ios } = useInstall();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (recentlyDismissed()) return;
    // Shown a moment after the page opens, not over the first paint.
    const timer = setTimeout(() => setOpen(true), 1500);
    return () => clearTimeout(timer);
  }, []);

  if (!open || installed || (!canPrompt && !ios)) return null;

  const later = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Storage blocked: the banner comes back next visit.
    }
    setOpen(false);
  };

  const install = async () => {
    const outcome = await promptInstall();
    if (outcome === "dismissed") later();
    else setOpen(false);
  };

  return (
    <div role="dialog" aria-labelledby="install-title" className="animate-pop absolute inset-x-3 bottom-24 z-40 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-900/8">
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 44px icon, nothing to optimise */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p id="install-title" className="text-sm font-bold text-foreground">
          {t("অ্যাপটি ইনস্টল করুন", "Install the app")}
        </p>
        <p className="text-xs leading-snug text-muted">
          {canPrompt
            ? t("হোম স্ক্রিন থেকে এক চাপেই খুলবে", "Open it from your home screen in one tap")
            : t("নিচের Share বোতাম চেপে “Add to Home Screen” বেছে নিন", "Tap Share below, then “Add to Home Screen”")}
        </p>
      </div>
      <button type="button" onClick={later} className="h-11 shrink-0 px-2 text-sm font-semibold text-muted">
        {t("পরে", "Later")}
      </button>
      {canPrompt && (
        <button type="button" onClick={install} className="h-11 shrink-0 rounded-xl bg-brand px-4 text-sm font-bold text-white active:scale-95">
          {t("ইনস্টল", "Install")}
        </button>
      )}
    </div>
  );
}
