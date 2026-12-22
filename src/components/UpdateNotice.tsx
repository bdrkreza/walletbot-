"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_BUILD } from "@/lib/app-version";
import { useT } from "./LangProvider";

/** Asked at most this often, and again whenever the app comes back to the screen. */
const CHECK_EVERY = 30 * 60_000;
/** The build the user said "Later" to: not offered again, until a newer one is out. */
const LATER_KEY = "walletbot:update-later";

function saidLater(build: string) {
  try {
    return localStorage.getItem(LATER_KEY) === build;
  } catch {
    return false;
  }
}

/** The server's build when it differs from this copy's, else null (or when it can't be told). */
async function newerBuild(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store", headers: { accept: "application/json" } });
    if (!res.ok || res.redirected) return null; // signed out meanwhile: the login page, not an answer
    const { build } = (await res.json()) as { build?: string };
    return build && build !== APP_BUILD ? build : null;
  } catch {
    return null;
  }
}

/** Asks the service worker to drop the pages it keeps, and waits until it has (a moment at most). */
function forgetKeptPages(): Promise<void> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve();
  return new Promise((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => done();
    worker.postMessage({ type: "forget" }, [channel.port2]);
    setTimeout(done, 2000);
  });
}

/**
 * When a new version is deployed while the app is open (an installed app can stay open for days),
 * says so and offers to load it; after "Later", not again for that version. Production only: in development every reload is a "new build".
 */
/** `className`: placing it, where the bar sits inside padding (the login page). */
export default function UpdateNotice({ className = "" }: { className?: string }) {
  const t = useT();
  const [ready, setReady] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < CHECK_EVERY) return;
      last = Date.now();
      const build = await newerBuild();
      if (build && !saidLater(build)) setReady(build);
    };
    // A moment after opening, not over the first paint; then on coming back and every so often.
    const first = setTimeout(check, 5000);
    const timer = setInterval(check, CHECK_EVERY);
    const onShow = () => void check();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onShow);
    };
  }, []);

  if (!ready) return null;

  const later = () => {
    try {
      localStorage.setItem(LATER_KEY, ready);
    } catch {
      // Storage blocked: it is offered again at the next check.
    }
    setReady(null);
  };

  const update = async () => {
    setUpdating(true);
    // The service worker too, so the copy kept for offline use is the new one.
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      // No service worker, or it couldn't be fetched: the reload still brings the new pages.
    }
    // The pages kept for offline use are of the old version: the reload would show one of them,
    // then load again (and again) as it found the server newer. Gone first, the reload brings the
    // new app in one go; they are kept anew in the background.
    await forgetKeptPages();
    window.location.reload();
  };

  return (
    <div role="status" className={`flex shrink-0 items-center gap-2 bg-brand px-3 py-1.5 text-[12px] font-semibold text-white ${className}`}>
      <Sparkles className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1">{t("অ্যাপের নতুন ভার্সন এসেছে", "A new version of the app is available")}</span>
      <button type="button" onClick={later} className="shrink-0 px-1.5 py-1 font-normal text-white/80">
        {t("পরে", "Later")}
      </button>
      <button
        type="button"
        onClick={update}
        disabled={updating}
        className="shrink-0 rounded-lg bg-white px-3 py-1 font-bold text-brand active:scale-95 disabled:opacity-70"
      >
        {updating ? t("আপডেট হচ্ছে…", "Updating…") : t("আপডেট করুন", "Update")}
      </button>
    </div>
  );
}
