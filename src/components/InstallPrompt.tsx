"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/LangProvider";

const DISMISSED_KEY = "walletbot:install-dismissed";
/** After "Later", ask again only after this long. */
const QUIET_MS = 14 * 24 * 60 * 60 * 1000;

/** Chrome's install event; not in TypeScript's DOM types. */
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return at > 0 && Date.now() - at < QUIET_MS;
  } catch {
    return false;
  }
}

/** iPhone/iPad Safari: no install event, the user adds it from the Share menu. */
function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

/** When the app is opened in a browser and not installed, offers to install it. */
export default function InstallPrompt() {
  const t = useT();
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (isInstalled() || recentlyDismissed()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep Chrome's own mini-bar away; the banner below asks instead
      setEvent(e as InstallEvent);
    };
    const onInstalled = () => {
      setEvent(null);
      setIos(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // Shown a moment after the page opens, not over the first paint.
    const timer = isIosSafari() ? setTimeout(() => setIos(true), 1500) : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      clearTimeout(timer);
    };
  }, []);

  if (!event && !ios) return null;

  const later = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Storage blocked: the banner comes back next visit.
    }
    setEvent(null);
    setIos(false);
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === "dismissed") later();
    else setEvent(null);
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
          {ios
            ? t("নিচের Share বোতাম চেপে “Add to Home Screen” বেছে নিন", "Tap Share below, then “Add to Home Screen”")
            : t("হোম স্ক্রিন থেকে এক চাপেই খুলবে", "Open it from your home screen in one tap")}
        </p>
      </div>
      <button type="button" onClick={later} className="h-11 shrink-0 px-2 text-sm font-semibold text-muted">
        {t("পরে", "Later")}
      </button>
      {event && (
        <button type="button" onClick={install} className="h-11 shrink-0 rounded-xl bg-brand px-4 text-sm font-bold text-white active:scale-95">
          {t("ইনস্টল", "Install")}
        </button>
      )}
    </div>
  );
}
