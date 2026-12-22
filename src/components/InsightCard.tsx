"use client";

import { Lightbulb, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/components/LangProvider";

const HIDDEN = "walletbot:insight-hidden";
const ASKED = "walletbot:insight-asked";

// Which week's advice was put away, read the way React wants an outside value.
const hiddenListeners = new Set<() => void>();
function subscribeHidden(fn: () => void) {
  hiddenListeners.add(fn);
  return () => hiddenListeners.delete(fn);
}
function hiddenWeek() {
  try {
    return localStorage.getItem(HIDDEN);
  } catch {
    return null;
  }
}

/**
 * This week's advice on Home: a few lines on how the week's spending went, written once a week.
 * When none is made yet, it is asked for once per visit, quietly when the phone is idle, and the
 * card appears when it comes. Put away with the cross, it stays away until next week.
 */
export default function InsightCard({ insight }: { insight: { week: string; lines: string[] | null } | null }) {
  const t = useT();
  const hidden = useSyncExternalStore(subscribeHidden, hiddenWeek, () => null);
  const [fetched, setFetched] = useState<{ week: string; lines: string[] } | null>(null);
  const week = insight?.week ?? null;
  const missing = !!insight && insight.lines === null;

  useEffect(() => {
    if (!missing || !week) return;
    try {
      if (sessionStorage.getItem(ASKED) === week) return;
      sessionStorage.setItem(ASKED, week);
    } catch {
      // Without session storage it is still asked, once per opening of Home.
    }
    if (!navigator.onLine) return;
    let gone = false;
    const ask = () =>
      fetch("/api/insights", { method: "POST" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { week?: string; lines?: string[] } | null) => {
          if (!gone && data?.week === week && Array.isArray(data.lines) && data.lines.length) setFetched({ week, lines: data.lines });
        })
        .catch(() => {});
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => void ask(), { timeout: 4000 });
    return () => {
      gone = true;
      cancel(handle);
    };
  }, [missing, week]);

  const lines = insight?.lines ?? (fetched?.week === week ? fetched?.lines : null);
  if (!week || !lines?.length || hidden === week) return null;

  const hide = () => {
    try {
      localStorage.setItem(HIDDEN, week);
    } catch {
      // Hidden for this view only.
    }
    hiddenListeners.forEach((fn) => fn());
  };

  return (
    <section className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-3.5" aria-label={t("এ সপ্তাহের পরামর্শ", "This week's advice")}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600" aria-hidden="true">
        <Lightbulb className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-xs font-bold text-sky-900">{t("এ সপ্তাহের পরামর্শ", "This week's advice")}</h2>
        <ul className="mt-1 space-y-1">
          {lines.map((line, i) => (
            <li key={i} className="text-[12px] leading-snug text-sky-800">
              {line}
            </li>
          ))}
        </ul>
      </div>
      <button
        type="button"
        onClick={hide}
        className="-m-1 rounded-lg p-1 text-sky-500 hover:bg-sky-100"
        aria-label={t("এ সপ্তাহে আর দেখাবে না", "Hide for this week")}
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}
