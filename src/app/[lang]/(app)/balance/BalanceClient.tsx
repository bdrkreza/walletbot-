"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { money, shortDate } from "@/lib/format";

const W = 340;
const H = 180;
const PAD = { left: 44, right: 10, top: 12, bottom: 22 };

/** Axis labels in lakh/thousand: "৳1.2L", "৳45k". */
function compact(n: number) {
  const a = Math.abs(n);
  const s = a >= 100_000 ? `${(a / 100_000).toFixed(a >= 1_000_000 ? 0 : 1)}L` : a >= 1000 ? `${Math.round(a / 1000)}k` : String(Math.round(a));
  return `${n < 0 ? "-" : ""}৳${s}`;
}

/** Three round tick values covering lo..hi. */
function ticks(lo: number, hi: number) {
  if (lo === hi) return [lo - 1, lo, lo + 1];
  const raw = (hi - lo) / 2;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  return [start, start + step, start + 2 * step, ...(start + 2 * step < hi ? [start + 3 * step] : [])];
}

function BalanceView({ days, points, tracked }: { days: number; points: { date: string; balance: number }[]; tracked: boolean }) {
  const t = useT();
  const lang = useLang();
  const [hover, setHover] = useState<number | null>(null);

  const ranges = [
    { d: 30, label: t("৩০ দিন", "30 days") },
    { d: 90, label: t("৯০ দিন", "90 days") },
    { d: 365, label: t("১ বছর", "1 year") },
  ];

  const header = (
    <>
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <h2 className="text-lg font-bold text-slate-900">{t("ব্যালেন্সের গ্রাফ", "Balance over time")}</h2>
    </>
  );

  if (!tracked || points.length === 0) {
    return (
      <div className="space-y-3.5 px-4 pb-6 pt-3">
        {header}
        <div className="rounded-3xl border border-slate-200/70 bg-white p-8 text-center">
          <p className="text-sm font-bold text-slate-700">{t("আগে ওয়ালেটের আসল ব্যালেন্স দিন", "Set your wallets' real balances first")}</p>
          <p className="mt-1 text-xs text-slate-500">
            {t("হোম পাতায় \"ওয়ালেট ও অ্যাকাউন্ট\" → \"আসল ব্যালেন্স দিন\"।", "On the home page: \"Wallets & accounts\" → \"Set real balances\".")}
          </p>
        </div>
      </div>
    );
  }

  const values = points.map((p) => p.balance);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const yt = ticks(lo, hi);
  const yMin = Math.min(yt[0], lo);
  const yMax = Math.max(yt[yt.length - 1], hi);
  const x = (i: number) => PAD.left + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join("");

  const first = points[0];
  const last = points[points.length - 1];
  const change = last.balance - first.balance;
  const lowest = points.reduce((a, p) => (p.balance < a.balance ? p : a));
  const highest = points.reduce((a, p) => (p.balance > a.balance ? p : a));
  const h = hover === null ? null : points[hover];

  function pick(e: React.PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  }

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3">
      {header}

      <div className="flex gap-2" role="group" aria-label={t("সময়", "Period")}>
        {ranges.map((r) => (
          <Link
            key={r.d}
            href={`/balance?d=${r.d}`}
            aria-current={days === r.d ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${
              days === r.d ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-200 hover:ring-emerald-300"
            }`}
          >
            {r.label}
          </Link>
        ))}
      </div>

      <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
        <p className="text-xs font-semibold text-slate-500">{h ? shortDate(h.date, lang) : t("এখন মোট", "Total now")}</p>
        <p className="font-num text-2xl font-extrabold text-slate-900">{money(h ? h.balance : last.balance)}</p>
        <p className={`mt-0.5 flex items-center gap-1 text-xs font-bold ${change >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
          {change >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
          {change >= 0 ? "+" : ""}
          {money(change)} {t(`${days} দিনে`, `in ${days} days`)}
        </p>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mt-3 w-full touch-none select-none"
          role="img"
          aria-label={t(
            `${days} দিনে ব্যালেন্স ${money(first.balance)} থেকে ${money(last.balance)}; সবচেয়ে কম ${money(lowest.balance)}, সবচেয়ে বেশি ${money(highest.balance)}`,
            `Balance over ${days} days went from ${money(first.balance)} to ${money(last.balance)}; lowest ${money(lowest.balance)}, highest ${money(highest.balance)}`,
          )}
        >
          {yt.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="currentColor" className="text-slate-100" strokeWidth="1" />
              <text x={PAD.left - 6} y={y(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px]">
                {compact(v)}
              </text>
            </g>
          ))}
          {[0, Math.floor((points.length - 1) / 2), points.length - 1].map((i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} className="fill-slate-400 text-[9px]">
              {shortDate(points[i].date, lang)}
            </text>
          ))}
          <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {h && hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="currentColor" className="text-slate-300" strokeWidth="1" />
              <circle cx={x(hover)} cy={y(h.balance)} r="4.5" fill="var(--viz-1)" stroke="var(--card, #fff)" strokeWidth="2" />
            </g>
          )}
          <rect
            x={PAD.left}
            y={0}
            width={W - PAD.left - PAD.right}
            height={H}
            fill="transparent"
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-2xl bg-slate-50 p-2.5">
            <p className="text-slate-500">{t("সবচেয়ে কম", "Lowest")}</p>
            <p className="font-num font-bold text-slate-900">{money(lowest.balance)}</p>
            <p className="text-[10px] text-slate-400">{shortDate(lowest.date, lang)}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-2.5">
            <p className="text-slate-500">{t("সবচেয়ে বেশি", "Highest")}</p>
            <p className="font-num font-bold text-slate-900">{money(highest.balance)}</p>
            <p className="text-[10px] text-slate-400">{shortDate(highest.date, lang)}</p>
          </div>
        </div>

        <details className="mt-3 text-xs">
          <summary className="cursor-pointer font-semibold text-slate-500">{t("দিনে দিনে দেখুন", "Show day by day")}</summary>
          <table className="mt-2 w-full">
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.date} className="border-t border-slate-100">
                  <td className="py-1 text-slate-500">{shortDate(p.date, lang)}</td>
                  <td className="font-num py-1 text-right font-bold text-slate-800">{money(p.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        {t(
          "শুধু যে ওয়ালেটের আসল ব্যালেন্স দেওয়া আছে সেগুলো ধরা হয়েছে। আজকের ব্যালেন্স থেকে পেছনের দিকে হিসাবের তারিখ ধরে গোনা।",
          "Only wallets with a real balance are counted. Worked back from today's balance by each entry's date.",
        )}
      </p>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function BalanceClient(props: import("react").ComponentProps<typeof BalanceView>) {
  useRememberScreen("balance", props);
  return <BalanceView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function BalanceRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="balance" fallback={children} view={(props: import("react").ComponentProps<typeof BalanceView>) => <BalanceView {...props} />} />;
}
