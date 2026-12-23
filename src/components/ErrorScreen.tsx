"use client";

import { RotateCw, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { isStaleAppError, mendWithNewVersion } from "@/lib/new-version";
import { useT } from "./LangProvider";

/**
 * What a screen shows when something on it failed (most often a save or a load on a weak
 * connection), in place of the browser's bare error page. "Try again" loads the screen afresh.
 */
export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  // Broken only because a new version is out (a file of this one gone): the new one is put in
  // instead, and nothing is said meanwhile (lib/new-version).
  const stale = isStaleAppError(error);
  const [mending, setMending] = useState(stale);

  useEffect(() => {
    console.error(error);
    if (!stale) return;
    void mendWithNewVersion().then((mended) => {
      if (!mended) setMending(false);
    });
  }, [error, stale]);

  if (mending) return <div aria-busy="true" className="flex-1" />;

  return (
    <div role="alert" className="flex min-h-full flex-1 flex-col items-center justify-center gap-3 px-8 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
        <WifiOff className="h-7 w-7" />
      </span>
      <h2 className="text-lg font-bold text-slate-900">{t("কিছু একটা ঠিকমতো হয়নি", "Something went wrong")}</h2>
      <p className="max-w-72 text-sm text-slate-600">
        {t(
          "সম্ভবত নেট সংযোগে সমস্যা। আপনার আগের সেভ করা হিসাব ঠিক আছে। আবার চেষ্টা করুন।",
          "Most likely the connection dropped. Entries you saved before are safe. Please try again.",
        )}
      </p>
      <button
        type="button"
        onClick={retry}
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white transition hover:bg-emerald-700"
      >
        <RotateCw className="h-4 w-4" />
        {t("আবার চেষ্টা করুন", "Try again")}
      </button>
    </div>
  );
}
