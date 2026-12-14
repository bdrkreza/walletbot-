"use client";

import { ArrowLeft, Printer, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/components/LangProvider";
import { shareText } from "@/lib/share";

/**
 * The report's toolbar: back to the app, share the month in a few lines (Android's share sheet:
 * WhatsApp, Messenger…; copied where there is none), and print (or save as PDF). Hidden on paper.
 */
export default function PrintBar({ back, summary }: { back: string; summary: string }) {
  const t = useT();
  const [note, setNote] = useState("");
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-2 print:hidden">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-emerald-700">
        <ArrowLeft className="h-4 w-4" /> {t("অ্যাপে ফিরুন", "Back to the app")}
      </Link>
      <div className="flex items-center gap-2">
        <span role="status" aria-live="polite" className="text-xs font-semibold text-emerald-700">
          {note}
        </span>
        <button
          type="button"
          onClick={async () => {
            const result = await shareText(summary, "My Wallet");
            setNote(
              result === "copied"
                ? t("কপি হয়েছে, যেখানে চান পেস্ট করুন", "Copied: paste it wherever you like")
                : result === "failed"
                  ? t("শেয়ার করা যায়নি", "Couldn't share")
                  : "",
            );
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-700 ring-1 ring-slate-200 hover:text-emerald-700 hover:ring-emerald-300"
        >
          <Share2 className="h-4 w-4" /> {t("শেয়ার", "Share")}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
        >
          <Printer className="h-4 w-4" /> {t("প্রিন্ট / PDF সেভ", "Print / Save PDF")}
        </button>
      </div>
    </div>
  );
}
