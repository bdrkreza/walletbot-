"use client";

import { ChevronRight, Gauge } from "lucide-react";
import { useEffect, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import type { AiSpeed, AiTimingRow } from "@/lib/ai-timing";
import { bn } from "@/lib/format";
import type { AiFailure } from "@/lib/parse";
import { noticeTime } from "@/lib/notifications";
import { aiSpeedReport } from "./actions";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";
const NAMES: Record<string, string> = { groq: "Groq", gemini: "Gemini", claude: "Claude" };
const providerName = (p: string | null) => (p ? (NAMES[p] ?? p) : "—");

type Report = { speed: AiSpeed; recent: AiTimingRow[] } | null;

/**
 * How fast the AI chat answers (Account → AI-র গতি): what is usual, what a slow answer is, which
 * provider answers and how fast, and how often one failed and why. Read when opened, not with the
 * page, so the Account page opens no slower for it.
 */
export default function AiSpeedSection() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="aiSpeedTitle">
      <h3 id="aiSpeedTitle" className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
        {t("AI-র গতি", "AI speed")}
      </h3>
      <div className={CARD}>
        <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <Gauge className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900">{t("চ্যাটের উত্তর আসতে কত সময় লাগে", "How long chat answers take")}</span>
            <span className="block truncate text-[11px] text-slate-500">{t("গত ৩০ দিনের মাপ, কোন AI উত্তর দিল", "The last 30 days, and which AI answered")}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
        </button>
      </div>
      {open && <AiSpeedSheet onClose={() => setOpen(false)} />}
    </section>
  );
}

function AiSpeedSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [report, setReport] = useState<Report | "loading">("loading");
  useEffect(() => {
    let live = true;
    aiSpeedReport()
      .catch(() => null)
      .then((r) => live && setReport(r));
    return () => {
      live = false;
    };
  }, []);
  const sec = (ms: number) => t(`${bn(Math.round(ms / 100) / 10, lang)} সে.`, `${bn(Math.round(ms / 100) / 10, lang)} s`);
  const why: Record<AiFailure, string> = {
    rate_limited: t("সীমা পেরিয়েছে", "over its limit"),
    timeout: t("সময় শেষ", "timed out"),
    failed: t("ব্যর্থ", "failed"),
  };
  const kind = (k: AiTimingRow["kind"]) => (k === "voice" ? t("ভয়েস", "Voice") : k === "photo" ? t("ছবি", "Photo") : t("লেখা", "Text"));

  return (
    <Sheet title={t("AI-র গতি", "AI speed")} onClose={onClose}>
      <div className="space-y-4 px-4 pb-6 pt-2">
        {report === "loading" ? (
          <div className="space-y-3" aria-busy="true">
            <div className="skeleton h-24 rounded-3xl" />
            <div className="skeleton h-32 rounded-3xl" />
          </div>
        ) : report === null ? (
          <p className="rounded-3xl bg-slate-100 p-4 text-sm text-slate-600">{t("এখন দেখা গেল না। নেট সংযোগ দেখে আবার খুলুন।", "Couldn't load it now. Check the connection and open it again.")}</p>
        ) : report.speed.count === 0 ? (
          <p className="rounded-3xl bg-slate-100 p-4 text-sm text-slate-600">
            {t("এখনো কোনো মাপ নেই। চ্যাট বা ভয়েসে কিছু বললে এখানে দেখা যাবে।", "Nothing measured yet. Say something in the chat or by voice and it shows here.")}
          </p>
        ) : (
          <>
            <div className={`${CARD} grid grid-cols-2 divide-x divide-slate-100`}>
              <div className="p-4">
                <p className="text-[11px] font-semibold text-slate-500">{t("সাধারণত", "Usually")}</p>
                <p className="font-num text-2xl font-extrabold text-slate-900">{sec(report.speed.total.median)}</p>
              </div>
              <div className="p-4">
                <p className="text-[11px] font-semibold text-slate-500">{t("ধীরগুলো (১০টায় ১টা এর বেশি)", "Slow ones (1 in 10 over)")}</p>
                <p className="font-num text-2xl font-extrabold text-amber-700">{sec(report.speed.total.p90)}</p>
              </div>
              <p className="col-span-2 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500">
                {t(
                  `গত ৩০ দিনে ${bn(report.speed.count, lang)}টি উত্তর। AI ছাড়া বাকি কাজে (হিসাব পড়া, চ্যাট সেভ) সাধারণত ${sec(report.speed.overhead)}।${report.speed.unanswered ? ` ${bn(report.speed.unanswered, lang)}টির উত্তর কোনো AI দেয়নি।` : ""}`,
                  `${report.speed.count} answers in the last 30 days. Besides the AI (reading the account, saving the chat) usually ${sec(report.speed.overhead)}.${report.speed.unanswered ? ` No AI answered ${report.speed.unanswered}.` : ""}`,
                )}
              </p>
            </div>

            <div>
              <h4 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("কোন AI কত দ্রুত", "Each AI's speed")}</h4>
              <ul className={`${CARD} divide-y divide-slate-100`}>
                {report.speed.providers.map((p) => {
                  const fails = Object.entries(p.failed) as [AiFailure, number][];
                  return (
                    <li key={p.provider} className="px-4 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-bold text-slate-900">{providerName(p.provider)}</span>
                        <span className="font-num text-sm font-bold text-slate-900">{p.answered ? sec(p.median) : "—"}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {p.answered
                          ? t(`${bn(p.answered, lang)}টি উত্তর · ধীরগুলো ${sec(p.p90)}`, `${p.answered} answers · slow ones ${sec(p.p90)}`)
                          : t("কোনো উত্তর দেয়নি", "Gave no answer")}
                        {fails.map(([k, n]) => ` · ${why[k]} ${bn(n, lang)}${t("বার", "×")}`).join("")}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h4 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("শেষ কয়েকটা", "The last few")}</h4>
              <ul className={`${CARD} divide-y divide-slate-100`}>
                {report.recent.map((r) => (
                  <li key={r.at} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900">
                        {kind(r.kind)} · {providerName(r.provider)}
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {noticeTime(r.at, lang)}
                        {r.tries.some((x) => x.error) &&
                          ` · ${r.tries
                            .filter((x) => x.error)
                            .map((x) => `${providerName(x.name)} ${why[x.error!]} (${sec(x.ms)})`)
                            .join(", ")}`}
                      </span>
                    </span>
                    <span className="font-num shrink-0 text-sm font-bold text-slate-900">{sec(r.total_ms)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
