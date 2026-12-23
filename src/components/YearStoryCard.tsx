"use client";

import { Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { bn, todayDhaka } from "@/lib/format";
import { offerYear } from "@/lib/year-review";

const HIDDEN = "walletbot:story-hidden";

// Which year's story was put away, read the way React wants an outside value.
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function hiddenYear() {
  try {
    return localStorage.getItem(HIDDEN);
  } catch {
    return null;
  }
}

/**
 * On Home from 15 December to 15 January: the year's story is ready (/review). Put away with the
 * cross, it stays away until next year's.
 */
export default function YearStoryCard() {
  const t = useT();
  const lang = useLang();
  const hidden = useSyncExternalStore(subscribe, hiddenYear, () => null);
  const today = todayDhaka();
  const year = offerYear(today);
  if (year === null || hidden === String(year)) return null;

  const y = lang === "en" ? String(year) : bn(year).replace(/,/g, "");
  const hide = () => {
    try {
      localStorage.setItem(HIDDEN, String(year));
    } catch {
      // Hidden for this view only.
    }
    listeners.forEach((fn) => fn());
  };

  return (
    <div className="flex items-center gap-1 rounded-2xl border border-violet-200 bg-violet-50 pr-1">
      <Link href="/review" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600" aria-hidden="true">
          <Sparkles className="h-4.5 w-4.5" />
        </span>
        <span className="min-w-0 flex-1 text-xs font-bold text-violet-900">
          {t(`${y} সালের গল্প তৈরি`, `Your ${y} story is ready`)}
          <span className="block text-[11px] font-normal text-violet-800">{t("বছরটা কেমন গেল, কয়েকটা কার্ডে", "How the year went, in a few cards")}</span>
        </span>
      </Link>
      <button type="button" onClick={hide} aria-label={t("সরিয়ে দিন", "Dismiss")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-violet-400 hover:bg-violet-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
