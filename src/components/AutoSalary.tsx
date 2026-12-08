"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { applyAutoSalary } from "@/app/[lang]/(app)/salary-actions";
import { taka } from "@/lib/format";
import { useLang, useT } from "@/components/LangProvider";

const CHECKED_KEY = "walletbot:salary-checked";

/** Once per browser session, adds this month's salary if it is due, and says so. */
export default function AutoSalary() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(CHECKED_KEY)) return;
      sessionStorage.setItem(CHECKED_KEY, "1");
    } catch {
      // Storage blocked: still check, the server adds the salary at most once a month.
    }
    let cancelled = false;
    applyAutoSalary()
      .then((res) => {
        if (cancelled || !res.added) return;
        setAdded(res.added);
        router.refresh();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (added === null) return;
    const timer = setTimeout(() => setAdded(null), 6000);
    return () => clearTimeout(timer);
  }, [added]);

  if (added === null) return null;

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
      <p className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl bg-foreground px-4 py-3 text-sm text-white shadow-lg">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
        {t(`এ মাসের বেতন ${taka(added, lang)} আয়ে যোগ হয়েছে`, `This month's salary of ${taka(added, lang)} was added to income`)}
        <button type="button" onClick={() => setAdded(null)} aria-label={t("বন্ধ করুন", "Close")} className="-mr-2 flex h-9 w-9 items-center justify-center">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </p>
    </div>
  );
}
