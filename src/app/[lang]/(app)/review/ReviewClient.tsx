"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, Share2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { ShowIncome, useIncomeHidden } from "@/components/PrivateIncome";
import { usePendingRows } from "@/components/use-pending-rows";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { bn, money, monthLabel, shortDate } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import type { TxRow } from "@/lib/queries";
import { shareFile } from "@/lib/share";
import { useLocalRange } from "@/lib/use-local-entries";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { yearReview, type YearReview } from "@/lib/year-review";

const WEEKDAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface Props {
  year: number;
  today: string;
  rows: TxRow[];
  /** The day of the first entry ever. */
  since: string | null;
  /** The year before's spending (to the same day, for the year still going). */
  before: number | null;
}

/** One card of the story: a gradient, a small heading, then what it tells. */
function Slide({ tone, label, children }: { tone: string; label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className={`flex min-h-104 w-full shrink-0 snap-center flex-col rounded-3xl bg-linear-to-br ${tone} p-6 text-white shadow-lg`}
    >
      <p className="text-xs font-bold uppercase tracking-wide text-white/80">{label}</p>
      <div className="mt-4 flex flex-1 flex-col">{children}</div>
    </section>
  );
}

/** A big figure with its line under it. */
function Big({ value, line }: { value: string; line?: ReactNode }) {
  return (
    <>
      <p className="font-num text-4xl font-extrabold tracking-tight">{value}</p>
      {line && <p className="mt-2 text-sm leading-relaxed text-white/90">{line}</p>}
    </>
  );
}

/** A label and a figure, side by side. */
function Pair({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white/15 p-3.5">
      <p className="text-xs text-white/80">{label}</p>
      <p className="font-num mt-0.5 text-lg font-extrabold">{value}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-white/80">{sub}</p>}
    </div>
  );
}

/**
 * The year's story as a picture to send (1080 × 1350, the shape social apps show whole), drawn on
 * a canvas in the app's own font. Income and what was saved are left out while they are hidden.
 */
async function drawPicture(lines: { label: string; value: string }[], title: string, footer: string): Promise<File | null> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  await document.fonts.ready;
  const font = getComputedStyle(document.body).fontFamily;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#059669");
  bg.addColorStop(0.55, "#0f766e");
  bg.addColorStop(1, "#312e81");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 64px ${font}`;
  ctx.fillText(title, 90, 190, W - 180);

  let y = 330;
  for (const l of lines) {
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.roundRect(70, y - 70, W - 140, 140, 32);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `500 36px ${font}`;
    ctx.fillText(l.label, 110, y + 12, 480);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 46px ${font}`;
    ctx.textAlign = "right";
    ctx.fillText(l.value, W - 110, y + 16, 400);
    ctx.textAlign = "left";
    y += 165;
  }

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = `600 34px ${font}`;
  ctx.fillText(footer, 90, H - 90);

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return blob ? new File([blob], `my-wallet-${title.replace(/\s+/g, "-")}.png`, { type: "image/png" }) : null;
}

/** The year told card by card (lib/year-review), with a picture of it to send at the end. */
/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function ReviewClient(props: Props) {
  useRememberScreen("review", props);
  return <ReviewView {...props} />;
}

/** In place of the loading shape: the story as it was last shown, until the fresh one is in. */
export function ReviewRecall({ children }: { children: ReactNode }) {
  return <Recall screen="review" fallback={children} view={(props: Props) => <ReviewView {...props} />} />;
}

function ReviewView({ year, today, rows: serverRows, since, before }: Props) {
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  // The phone's copy when it is as new, with what waits to be sent laid over (as /year does).
  const kept = useLocalRange(from, to, serverRows) ?? serverRows;
  const { rows } = usePendingRows(kept, from, to);
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const shut = useIncomeHidden();
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);

  const r: YearReview = yearReview(
    year,
    rows.map((x) => ({ kind: x.kind, amount: x.amount, date: x.occurred_on, category: catOf(x), note: x.note })),
    today,
    since,
    before,
  );
  const y = lang === "en" ? String(year) : bn(year).replace(/,/g, "");
  const n = (v: number) => bn(v, lang);
  const going = r.until < `${year}-12-31`;

  const slides: { key: string; tone: string; label: string; body: ReactNode }[] = [];
  slides.push({
    key: "intro",
    tone: "from-indigo-600 to-violet-700",
    label: t(`${y} সাল`, `${y}`),
    body: (
      <>
        <p className="text-3xl font-extrabold leading-snug">{t(`${y} সালে আপনার টাকার গল্প`, `Your money in ${y}`)}</p>
        <p className="mt-3 text-sm leading-relaxed text-white/90">
          {t(
            `এ বছর ${n(r.entries)}টা হিসাব লিখেছেন, ${n(r.daysWritten)} দিনে।${going ? " বছর এখনো চলছে: আজ পর্যন্ত ধরা হলো।" : ""}`,
            `You wrote down ${r.entries} entries this year, on ${r.daysWritten} days.${going ? " The year isn't over: counted up to today." : ""}`,
          )}
        </p>
        <p className="mt-auto pt-6 text-xs text-white/75">{t("পাশে টেনে পরেরটা দেখুন", "Swipe for the next one")}</p>
      </>
    ),
  });

  if (r.expense > 0) {
    slides.push({
      key: "spent",
      tone: "from-rose-500 to-orange-500",
      label: t("মোট খরচ", "Spent in all"),
      body: (
        <>
          <Big value={money(r.expense)} line={t(`দিনে গড়ে ${money(r.perDay)}`, `${money(r.perDay)} a day on average`)} />
          {r.change !== null && (
            <p className="mt-auto rounded-2xl bg-white/15 p-3.5 text-sm font-semibold">
              {r.change === 0
                ? t(`গত বছরের ${going ? "এই সময়ের " : ""}সমান`, `The same as ${going ? "this time " : ""}last year`)
                : r.change > 0
                  ? t(`গত বছরের ${going ? "এই সময়ের " : ""}চেয়ে ${n(r.change)}% বেশি`, `${r.change}% more than ${going ? "this time " : ""}last year`)
                  : t(`গত বছরের ${going ? "এই সময়ের " : ""}চেয়ে ${n(-r.change)}% কম`, `${-r.change}% less than ${going ? "this time " : ""}last year`)}
            </p>
          )}
        </>
      ),
    });
  }

  if (r.income > 0) {
    slides.push({
      key: "saved",
      tone: "from-emerald-500 to-teal-700",
      label: t("আয় আর জমা", "Income and savings"),
      body: shut ? (
        <>
          <p className="text-lg font-bold">{t("আয় লুকানো আছে", "Income is hidden")}</p>
          <p className="mt-2 text-sm text-white/90">{t("দেখতে চাইলে খুলুন।", "Show it to see this card.")}</p>
          <ShowIncome className="mt-4 self-start" />
        </>
      ) : (
        <>
          <Big
            value={money(r.saved)}
            line={
              r.rate !== null && r.rate >= 0
                ? t(`জমেছে: আয়ের ${n(r.rate)}%`, `Saved: ${r.rate}% of what came in`)
                : t("আয়ের চেয়ে খরচ বেশি হয়েছে", "More went out than came in")
            }
          />
          <div className="mt-auto grid grid-cols-2 gap-2 pt-6">
            <Pair label={t("আয়", "Income")} value={money(r.income)} />
            <Pair label={t("খরচ", "Spent")} value={money(r.expense)} />
          </div>
        </>
      ),
    });
  }

  if (r.top.length > 0) {
    slides.push({
      key: "top",
      tone: "from-sky-500 to-indigo-600",
      label: t("কোন খাতে সবচেয়ে বেশি", "Where most of it went"),
      body: (
        <>
          <p className="text-2xl font-extrabold">{nameIn(r.top[0].category, lang)}</p>
          <p className="mt-1 text-sm text-white/90">{t(`সব খরচের ${n(r.top[0].share)}%`, `${r.top[0].share}% of all spending`)}</p>
          <ul className="mt-auto space-y-3 pt-6">
            {r.top.map((c) => (
              <li key={c.category}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-bold">{nameIn(c.category, lang)}</span>
                  <span className="font-num shrink-0">{money(c.amount)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-white/20">
                  <div className="h-2 rounded-full bg-white/80" style={{ width: `${(c.amount / r.top[0].amount) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (r.heaviestMonth && r.biggest) {
    slides.push({
      key: "peaks",
      tone: "from-amber-500 to-rose-600",
      label: t("সবচেয়ে বড়", "The biggest"),
      body: (
        <div className="space-y-2">
          <Pair label={t("সবচেয়ে খরুচে মাস", "Heaviest month")} value={monthLabel(r.heaviestMonth.month, lang)} sub={money(r.heaviestMonth.amount)} />
          {r.heaviestDay && <Pair label={t("সবচেয়ে খরুচে দিন", "Heaviest day")} value={shortDate(r.heaviestDay.date, lang)} sub={money(r.heaviestDay.amount)} />}
          <Pair
            label={t("এক খরচে সবচেয়ে বেশি", "Biggest single expense")}
            value={money(r.biggest.amount)}
            sub={`${nameIn(r.biggest.category, lang)}${r.biggest.note ? ` · ${r.biggest.note}` : ""} · ${shortDate(r.biggest.date, lang)}`}
          />
        </div>
      ),
    });
  }

  if (r.countedDays > 0) {
    slides.push({
      key: "free",
      tone: "from-orange-500 to-pink-600",
      label: t("খরচ ছাড়া দিন", "Days without spending"),
      body: (
        <>
          <Big
            value={t(`${n(r.freeDays)} দিন`, `${r.freeDays} days`)}
            line={t(`${n(r.countedDays)} দিনের মধ্যে কিছুই খরচ হয়নি`, `of ${r.countedDays} with nothing spent`)}
          />
          <div className="mt-auto grid grid-cols-2 gap-2 pt-6">
            <Pair label={t("টানা সবচেয়ে বেশি", "Longest run")} value={t(`${n(r.bestRun)} দিন`, `${r.bestRun} days`)} />
            {r.weekday && <Pair label={t("সবচেয়ে বেশি খরচের বার", "Costliest weekday")} value={(lang === "en" ? WEEKDAYS_EN : WEEKDAYS)[r.weekday.day]} />}
          </div>
        </>
      ),
    });
  }

  // What the picture says: the same figures, income left out while it is hidden.
  const picture = [
    { label: t("মোট খরচ", "Spent"), value: money(r.expense) },
    ...(shut || r.income <= 0 ? [] : [{ label: t("জমেছে", "Saved"), value: money(r.saved) }]),
    ...(r.top[0] ? [{ label: t("সবচেয়ে বেশি খাতে", "Top category"), value: nameIn(r.top[0].category, lang) }] : []),
    ...(r.countedDays > 0 ? [{ label: t("খরচ ছাড়া দিন", "No-spend days"), value: n(r.freeDays) }] : []),
    ...(r.countedDays > 0 ? [{ label: t("টানা সবচেয়ে বেশি", "Longest run"), value: t(`${n(r.bestRun)} দিন`, `${r.bestRun} days`) }] : []),
    { label: t("হিসাব লেখা হয়েছে", "Entries"), value: n(r.entries) },
  ];

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await drawPicture(picture, t(`${y} সালের টাকার গল্প`, `My money in ${y}`), "My Wallet");
      if (!file) {
        haptic("error");
        toast(t("ছবিটা বানানো গেল না", "Couldn't make the picture"));
        return;
      }
      const result = await shareFile(file, "My Wallet");
      if (result === "downloaded") toast(t("ছবিটা ডাউনলোডে রাখা হলো", "The picture was saved to Downloads"));
    } finally {
      setBusy(false);
    }
  };

  slides.push({
    key: "end",
    tone: "from-emerald-600 to-indigo-800",
    label: t("এক নজরে", "At a glance"),
    body: (
      <>
        <ul className="space-y-2">
          {picture.map((l) => (
            <li key={l.label} className="flex items-baseline justify-between gap-3 rounded-xl bg-white/15 px-3.5 py-2.5 text-sm">
              <span className="text-white/85">{l.label}</span>
              <span className="font-num truncate font-extrabold">{l.value}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={share}
          disabled={busy}
          className="mt-auto inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white/20 px-4 text-sm font-bold transition active:scale-[0.98] disabled:opacity-60"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          {t("ছবি হিসেবে শেয়ার করুন", "Share as a picture")}
        </button>
      </>
    ),
  });

  const go = (i: number) => {
    const el = strip.current?.children[i] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };
  const onScroll = () => {
    const el = strip.current;
    if (!el) return;
    const kids = [...el.children] as HTMLElement[];
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    kids.forEach((k, i) => {
      if (Math.abs(k.offsetLeft - el.offsetLeft + k.offsetWidth / 2 - mid) < Math.abs(kids[best].offsetLeft - el.offsetLeft + kids[best].offsetWidth / 2 - mid)) best = i;
    });
    if (best !== at) setAt(best);
  };

  return (
    <div className="space-y-3.5 px-4 pb-6 pt-3">
      <Link href={year === Number(today.slice(0, 4)) ? "/year" : `/year?y=${year}`} className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("বছরের হিসাব", "Year in review")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t(`${y} সালের গল্প`, `${y}, the story`)}</h2>
        <p className="text-xs text-slate-500">{t("আপনার বছরটা কয়েকটা কার্ডে", "Your year in a few cards")}</p>
      </div>

      {r.entries === 0 ? (
        <div className="rounded-3xl border border-slate-200/70 bg-white p-8 text-center text-sm text-slate-500">{t("এই বছরে কোনো হিসাব নেই", "Nothing recorded this year")}</div>
      ) : (
        <>
          <div ref={strip} onScroll={onScroll} data-no-swipe className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4">
            {slides.map((s) => (
              <Slide key={s.key} tone={s.tone} label={s.label}>
                {s.body}
              </Slide>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => go(at - 1)}
              disabled={at === 0}
              aria-label={t("আগের কার্ড", "Previous card")}
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex gap-1.5" aria-hidden="true">
              {slides.map((s, i) => (
                <span key={s.key} className={`h-2 rounded-full transition-all ${i === at ? "w-5 bg-emerald-600" : "w-2 bg-slate-300"}`} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => go(at + 1)}
              disabled={at === slides.length - 1}
              aria-label={t("পরের কার্ড", "Next card")}
              className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <p className="sr-only" aria-live="polite">
            {t(`${n(at + 1)} / ${n(slides.length)}`, `${at + 1} of ${slides.length}`)}
          </p>
        </>
      )}
    </div>
  );
}
