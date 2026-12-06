"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { money } from "@/lib/format";

export interface AnalyticsData {
  categories: { name: string; total: number; color: string }[];
  week: { date: string; label: string; value: number }[];
}

const card = "card-shadow rounded-3xl border border-slate-900/6 bg-white p-4";

export default function AnalyticsClient({ data }: { data: AnalyticsData }) {
  const [focus, setFocus] = useState<string | null>(null);
  const cats = data.categories;
  const total = cats.reduce((s, c) => s + c.total, 0);
  const focused = cats.find((c) => c.name === focus);

  const r = 45;
  const C = 2 * Math.PI * r;
  const segments = cats.map((c, i) => ({
    ...c,
    len: (c.total / total) * C,
    offset: (cats.slice(0, i).reduce((s, x) => s + x.total, 0) / total) * C,
  }));

  const maxDay = Math.max(...data.week.map((d) => d.value), 2000);
  const avg = Math.round(data.week.reduce((s, d) => s + d.value, 0) / 7);
  const top = cats[0];

  return (
    <div className="space-y-4 px-4 pb-6 pt-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">খরচ ও আয়ের বিশ্লেষণ</h2>
        <p className="text-xs text-slate-500">খাতভিত্তিক ব্যয় ও সাপ্তাহিক প্রবণতা</p>
      </div>

      <div className={card}>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800">খাতভিত্তিক ব্যয় (Category Breakdown)</span>
          <span className="text-[11px] font-medium text-slate-400">ট্যাপ করে দেখুন</span>
        </div>

        <div className="flex flex-col items-center">
          <div className="relative my-1 flex items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className="h-44 w-44 -rotate-90"
              role="img"
              aria-label={`মোট ব্যয় ${money(total)}: ${cats.map((c) => `${c.name} ${money(c.total)}`).join(", ")}`}
            >
              <circle cx="60" cy="60" r={r} fill="transparent" stroke="#f1f5f9" strokeWidth="14" />
              {segments.map((s) => (
                <circle
                  key={s.name}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="transparent"
                  stroke={s.color}
                  strokeWidth={focus === s.name ? 16 : 14}
                  strokeDasharray={`${s.len} ${C}`}
                  strokeDashoffset={-s.offset}
                  className="donut-segment"
                  onClick={() => setFocus(s.name)}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="text-[11px] font-medium text-slate-400">{focused ? focused.name : "মোট ব্যয়"}</span>
              <span className="font-num mt-0.5 text-sm font-extrabold text-slate-900">{money(focused ? focused.total : total)}</span>
            </div>
          </div>

          <div className="mt-3 w-full space-y-2">
            {total === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">এই মাসে কোনো ব্যয়ের তথ্য নেই।</p>
            ) : (
              cats.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={focus === c.name}
                  onClick={() => setFocus(focus === c.name ? null : c.name)}
                  className={`flex w-full items-center justify-between rounded-xl p-2 transition hover:bg-slate-100 ${
                    focus === c.name ? "bg-slate-100" : "bg-slate-50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                    <span className="text-xs font-bold text-slate-800">{c.name}</span>
                  </span>
                  <span className="font-num text-right">
                    <span className="text-xs font-extrabold text-slate-900">{money(c.total)}</span>
                    <span className="ml-1 text-[10px] text-slate-500">({((c.total / total) * 100).toFixed(1)}%)</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className={card}>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-800">সাপ্তাহিক ব্যয়ের চিত্র (Weekly Trend)</h3>
            <p className="text-[11px] text-slate-400">গত ৭ দিনের দৈনিক খরচ</p>
          </div>
          <span className="font-num rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">গড়: {money(avg)}</span>
        </div>
        <div className="grid h-32 grid-cols-7 items-end gap-2 border-b border-slate-100 pb-1 pt-4">
          {data.week.map((d) => {
            const h = Math.max(6, Math.round((d.value / maxDay) * 100));
            return (
              <div key={d.date} className="flex h-full flex-col items-center justify-end" title={`${d.label}: ${money(d.value)}`}>
                <span className="font-num mb-1 text-[9px] font-bold text-slate-500">
                  {d.value > 0 ? `${(d.value / 1000).toFixed(1)}k` : ""}
                </span>
                <div
                  style={{ height: `${h}%` }}
                  className={`w-full max-w-5.5 rounded-t-lg transition-all duration-500 ${
                    d.value > 0 ? "bg-linear-to-t from-emerald-600 to-teal-400" : "bg-slate-100"
                  }`}
                />
                <span className="mt-1.5 text-[10px] font-semibold text-slate-600">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {top && (
        <div className="flex items-center gap-3 rounded-2xl bg-linear-to-r from-slate-900 to-slate-800 p-4 text-white shadow-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="text-xs leading-relaxed">
            <span className="block font-bold text-emerald-300">সর্বোচ্চ ব্যয়ের খাত: {top.name}</span>
            <span className="text-slate-300">
              মোট ব্যয়ের <strong>{Math.round((top.total / total) * 100)}%</strong> ({money(top.total)}) এই খাতে খরচ হয়েছে।
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
