"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useT } from "@/components/LangProvider";

/** The report's toolbar: back to the app, and print (or save as PDF). Hidden on paper. */
export default function PrintBar({ back }: { back: string }) {
  const t = useT();
  return (
    <div className="mb-6 flex items-center justify-between print:hidden">
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-emerald-700">
        <ArrowLeft className="h-4 w-4" /> {t("অ্যাপে ফিরুন", "Back to the app")}
      </Link>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
      >
        <Printer className="h-4 w-4" /> {t("প্রিন্ট / PDF সেভ", "Print / Save PDF")}
      </button>
    </div>
  );
}
