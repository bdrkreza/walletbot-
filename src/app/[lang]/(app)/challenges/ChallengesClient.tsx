"use client";

import { ArrowLeft, Ban, Check, Flame, Info, PiggyBank, Plus, Target, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import {
  addDays,
  CHALLENGE_KINDS,
  challengeOrder,
  challengeState,
  daysIn,
  MAX_DAYS,
  saveTotal,
  spentDays,
  streakOf,
  weeksOf,
  type Challenge,
  type ChallengeKind,
  type ChallengeState,
  type DaySpend,
} from "@/lib/challenges";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, monthEnd, shortDate } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import type { Lang, T } from "@/lib/i18n";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { applyChallenges } from "@/lib/waiting-apply";
import type { ChallengeInput } from "./actions";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

const KINDS = (t: T): Record<ChallengeKind, { label: string; icon: LucideIcon; tile: string; bar: string }> => ({
  nospend: { label: t("খরচ ছাড়া দিন", "No-spend days"), icon: Ban, tile: "bg-orange-50 text-orange-600", bar: "bg-orange-500" },
  cap: { label: t("খাতে সীমা", "Category cap"), icon: Target, tile: "bg-teal-50 text-teal-600", bar: "bg-teal-500" },
  save: { label: t("সপ্তাহে সঞ্চয়", "Weekly saving"), icon: PiggyBank, tile: "bg-pink-50 text-pink-600", bar: "bg-pink-500" },
});

/** The date with its year when it is not this year's: "১০ জানু" or "১০ জানু ২০২৭". */
const dateOf = (date: string, today: string, lang: Lang) =>
  date.slice(0, 4) === today.slice(0, 4) ? shortDate(date, lang) : `${shortDate(date, lang)} ${bn(Number(date.slice(0, 4)), lang).replace(/[,،]/g, "")}`;

/** A ready challenge offered when there are none, filled into the form. */
interface Preset {
  kind: ChallengeKind;
  name: string;
  days: number;
  target?: number;
  step?: number;
}

/**
 * Days without spending, and challenges to save: a few days without spending to reach, a category
 * kept under a sum, or a little more put aside each week. Worked out from the entries (lib/challenges).
 */
function ChallengesView({ challenges, spend, since, today, missing }: { challenges: Challenge[]; spend: DaySpend[]; since: string | null; today: string; missing: boolean }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Challenge | Preset | "new" | null>(null);
  const kinds = KINDS(t);
  const streak = streakOf(spentDays(spend), today, since);
  const list = challengeOrder(challenges, today);
  const running = list.filter((c) => c.end >= today);
  const ended = list.filter((c) => c.end < today);

  const presets: Preset[] = [
    { kind: "nospend", name: t("এ সপ্তাহে ৩ দিন খরচ ছাড়া", "3 no-spend days this week"), days: 7, target: 3 },
    { kind: "nospend", name: t("এ মাসে ১০ দিন খরচ ছাড়া", "10 no-spend days this month"), days: 30, target: 10 },
    { kind: "save", name: t("৫২ সপ্তাহের সঞ্চয়", "52-week saving"), days: 364, step: 10 },
  ];

  function remove(c: Challenge) {
    confirm({
      title: t("চ্যালেঞ্জটি মুছবেন?", "Delete this challenge?"),
      message: t(`"${c.name}" মুছে যাবে।`, `"${c.name}" will be deleted.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteChallenge", [c.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${c.name}`, `To delete · ${c.name}`) })).message),
    });
  }

  async function mark(c: Challenge, week: number, on: boolean) {
    if (on) haptic("success");
    const res = await runOrKeep("markWeek", [c.id, week, on], t, {
      done: on ? t(`সপ্তাহ ${bn(week, lang)}: জমা হলো`, `Week ${week}: saved`) : t("চিহ্ন তুলে দেওয়া হলো", "Unmarked"),
      label: t(`সঞ্চয় · ${c.name}`, `Saving · ${c.name}`),
    });
    if (!res.ok) toast(res.message);
  }

  const card = (c: Challenge) => {
    const k = kinds[c.kind];
    const s = challengeState(c, spend, today);
    const pct = s.need > 0 ? Math.min(100, Math.round((s.have / s.need) * 100)) : 0;
    const over = c.kind === "cap" && s.status === "failed";
    return (
      <div key={c.id} className={CARD}>
        <SwipeRow onEdit={() => setEditing(c)} onDelete={() => remove(c)}>
          <button type="button" onClick={() => setEditing(c)} className="flex w-full items-start gap-3 bg-white px-4 pb-2 pt-3.5 text-left">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${k.tile}`} aria-hidden="true">
              <k.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-900">{c.name}</span>
              <span className="block truncate text-[11px] text-slate-500">
                {k.label}
                {c.kind === "cap" && c.category ? ` · ${nameIn(c.category, lang)}` : ""} · {dateOf(c.start, today, lang)} – {dateOf(c.end, today, lang)}
              </span>
            </span>
            <StatusChip state={s} today={today} start={c.start} t={t} lang={lang} />
          </button>
        </SwipeRow>
        <div className="space-y-2 px-4 pb-3.5">
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={c.name}>
            <div className={`h-full rounded-full ${over ? "bg-rose-500" : s.status === "done" ? "bg-emerald-500" : k.bar}`} style={{ width: `${over ? 100 : pct}%` }} />
          </div>
          <p className="text-xs text-slate-600">{detail(c, s, t, lang)}</p>
          {c.kind === "save" && <Weeks c={c} s={s} onMark={mark} />}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("চ্যালেঞ্জ", "Challenges")}</h2>
          <p className="text-xs text-slate-500">{t("খরচ ছাড়া দিন আর সঞ্চয়ের চ্যালেঞ্জ", "No-spend days and saving challenges")}</p>
        </div>
        <button type="button" onClick={() => setEditing("new")} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("নতুন", "New")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-orange-500 via-orange-600 to-rose-600 p-5 text-white shadow-lg shadow-orange-600/20">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15" aria-hidden="true">
            <Flame className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-orange-100">{t("টানা খরচ ছাড়া", "No-spend streak")}</p>
            <p className="text-2xl font-extrabold tracking-tight">{t(`${bn(streak.current, lang)} দিন`, `${streak.current} ${streak.current === 1 ? "day" : "days"}`)}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-orange-50">
          {streak.todayFree
            ? streak.current > 1
              ? t("আজও এখনো কোনো খরচ নেই, ধরে রাখুন!", "Nothing spent today yet: keep it going!")
              : t("আজ এখনো কোনো খরচ নেই।", "Nothing spent today yet.")
            : t("আজ খরচ হয়েছে। কাল থেকে আবার শুরু।", "Spent today. Start again tomorrow.")}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-orange-100">{t("সবচেয়ে লম্বা (এক বছরে)", "Longest (in a year)")}</p>
            <p className="text-sm font-bold">{t(`${bn(streak.best, lang)} দিন`, `${streak.best} days`)}</p>
          </div>
          <div>
            <p className="text-orange-100">{t("এ মাসে খরচ ছাড়া", "No-spend this month")}</p>
            <p className="text-sm font-bold">{t(`${bn(streak.monthFree, lang)} দিন`, `${streak.monthFree} days`)}</p>
          </div>
        </div>
        {/* #fff, not bg-white: that one turns into a dark card in dark mode, on the orange card too. */}
        <div className="mt-3 flex gap-0.75" aria-label={t("গত ৩০ দিন", "The last 30 days")} role="img">
          {streak.last30.map((d) => (
            <span
              key={d.date}
              title={shortDate(d.date, lang)}
              className={`h-4 flex-1 rounded-[3px] ${d.free === null ? "border border-white/25" : d.free ? "bg-[#fff]" : "bg-white/25"}`}
            />
          ))}
        </div>
        <p className="mt-1 flex justify-between text-[10px] text-orange-100">
          <span>{t("৩০ দিন আগে", "30 days ago")}</span>
          <span>{t("আজ", "Today")}</span>
        </p>
      </section>

      {running.length > 0 ? (
        <div className="space-y-3">{running.map(card)}</div>
      ) : (
        !missing && (
          <div className={`${CARD} p-5`}>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-center text-sm font-bold text-slate-900">{t("একটা চ্যালেঞ্জ নিন", "Take on a challenge")}</p>
            <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
              {t("খরচ ছাড়া কয়েকটা দিন, একটা খাতে খরচের সীমা, বা প্রতি সপ্তাহে একটু বেশি করে জমানো।", "A few days without spending, a cap on a category, or a little more put aside each week.")}
            </p>
            <div className="mt-3 space-y-2">
              {presets.map((p) => {
                const k = kinds[p.kind];
                return (
                  <button key={p.name} type="button" onClick={() => setEditing(p)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-slate-50 px-3 text-left">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${k.tile}`} aria-hidden="true">
                      <k.icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{p.name}</span>
                    <Plus className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        )
      )}

      {ended.length > 0 && (
        <section className="space-y-3">
          <h3 className="px-1 text-xs font-bold text-slate-500">{t("শেষ হওয়া চ্যালেঞ্জ", "Ended")}</h3>
          <div className="space-y-3 opacity-85">{ended.map(card)}</div>
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "যে দিনে কোনো খরচ লেখা নেই, সেটাই খরচ ছাড়া দিন: তাই খরচ হলে লিখে রাখুন, নইলে হিসাব ঠিক থাকবে না। প্রথম লেখার আগের দিনগুলো ধরা হয় না।",
          "A day with no expense written down counts as a no-spend day, so write down what you spend, or the count will be off. Days before your first entry aren't counted.",
        )}
      </p>

      {editing && (
        <ChallengeSheet
          key={editing === "new" ? "new" : "id" in editing ? editing.id : editing.name}
          from={editing === "new" ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

function StatusChip({ state, today, start, t, lang }: { state: ChallengeState; today: string; start: string; t: T; lang: Lang }) {
  const [label, tone] =
    state.status === "upcoming"
      ? [t(`শুরু ${dateOf(start, today, lang)}`, `Starts ${dateOf(start, today, lang)}`), "bg-slate-100 text-slate-600"]
      : state.status === "done"
        ? [t("জিতেছেন", "Won"), "bg-emerald-100 text-emerald-700"]
        : state.status === "failed"
          ? [t("হলো না", "Missed"), "bg-rose-100 text-rose-700"]
          : state.status === "over"
            ? [t("শেষ", "Ended"), "bg-slate-100 text-slate-600"]
            : [t(`${bn(state.daysLeft, lang)} দিন বাকি`, `${state.daysLeft}d left`), "bg-amber-100 text-amber-800"];
  return (
    <span className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>
      {state.status === "done" && <Trophy className="h-3 w-3" aria-hidden="true" />}
      {label}
    </span>
  );
}

/** One line on where a challenge stands. */
function detail(c: Challenge, s: ChallengeState, t: T, lang: Lang): string {
  if (c.kind === "nospend") {
    const base = t(`${bn(s.have, lang)}/${bn(s.need, lang)} দিন খরচ ছাড়া`, `${s.have}/${s.need} no-spend days`);
    if (s.status !== "on") return base;
    return `${base} · ${t(`আর ${bn(s.need - s.have, lang)} দিন লাগবে`, `${s.need - s.have} more to go`)}`;
  }
  if (c.kind === "cap") {
    const base = t(`খরচ ${money(s.have)} / ${money(s.need)}`, `Spent ${money(s.have)} of ${money(s.need)}`);
    if (s.status === "failed") return `${base} · ${t(`${money(s.have - s.need)} বেশি`, `${money(s.have - s.need)} over`)}`;
    if (s.status === "on" && s.perDay !== null) return `${base} · ${t(`দিনে ${money(s.perDay)} পর্যন্ত`, `up to ${money(s.perDay)} a day`)}`;
    return base;
  }
  const base = t(`জমা ${money(s.have)} / ${money(s.need)}`, `Saved ${money(s.have)} of ${money(s.need)}`);
  if (s.status === "on" && s.week && s.weekAmount !== null) {
    const now = t(`এ সপ্তাহে (সপ্তাহ ${bn(s.week, lang)}) রাখুন ${money(s.weekAmount)}`, `This week (week ${s.week}): put aside ${money(s.weekAmount)}`);
    return `${base} · ${now}`;
  }
  return base;
}

/** The weeks of a weekly savings challenge, each pressed when its money is put aside. */
function Weeks({ c, s, onMark }: { c: Challenge; s: ChallengeState; onMark: (c: Challenge, week: number, on: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const weeks = weeksOf(c.start, c.end);
  const marked = new Set(c.ticks);
  const step = c.step ?? 0;
  return (
    <div>
      {s.behind.length > 0 && s.status === "on" && (
        <p className="mb-1.5 text-[11px] font-semibold text-amber-700">
          {t(`${bn(s.behind.length, lang)} সপ্তাহ জমা বাকি পড়ে আছে`, `${s.behind.length} ${s.behind.length === 1 ? "week" : "weeks"} not saved yet`)}
        </p>
      )}
      <div className="flex flex-wrap gap-1" aria-label={t("সপ্তাহগুলো", "Weeks")}>
        {Array.from({ length: weeks }, (_, i) => i + 1).map((w) => {
          const on = marked.has(w);
          const now = s.week === w;
          return (
            <button
              key={w}
              type="button"
              aria-pressed={on}
              aria-label={t(`সপ্তাহ ${bn(w, lang)}, ${money(step * w)}`, `Week ${w}, ${money(step * w)}`)}
              onClick={() => onMark(c, w, !on)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-bold ${
                on ? "bg-pink-500 text-white" : now ? "border-2 border-pink-400 bg-pink-50 text-pink-700" : s.behind.includes(w) ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"
              }`}
            >
              {on ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : bn(w, lang)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChallengeSheet({ from, today, onClose, onSaved }: { from: Challenge | Preset | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const kinds = KINDS(t);
  const saved = from && "id" in from ? from : null;
  const preset = from && !("id" in from) ? from : null;
  const [kind, setKind] = useState<ChallengeKind>(from?.kind ?? "nospend");
  const [name, setName] = useState(from?.name ?? "");
  const [start, setStart] = useState(saved?.start ?? today);
  const [end, setEnd] = useState(saved?.end ?? addDays(today, (preset?.days ?? 7) - 1));
  const [target, setTarget] = useState(saved && saved.kind !== "save" ? String(saved.target) : preset?.target ? String(preset.target) : "");
  const [step, setStep] = useState(saved?.step ? String(saved.step) : preset?.step ? String(preset.step) : "");
  const categories = catalog.names("expense");
  const [category, setCategory] = useState(saved?.category ?? categories[0] ?? "");
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";

  const days = end >= start ? daysIn(start, end) : 0;
  const weeks = days ? weeksOf(start, end) : 0;
  const stepValue = parseAmountInput(step);
  const targetValue = parseAmountInput(target);
  const fallbackName =
    kind === "nospend"
      ? t(`${bn(targetValue ?? 0, lang)} দিন খরচ ছাড়া`, `${targetValue ?? 0} no-spend days`)
      : kind === "cap"
        ? t(`${nameIn(category, lang)}: ${money(targetValue ?? 0)}-এর মধ্যে`, `${nameIn(category, lang)} under ${money(targetValue ?? 0)}`)
        : t(`${bn(weeks, lang)} সপ্তাহের সঞ্চয়`, `${weeks}-week saving`);

  const lengths: { label: string; end: string }[] = [
    { label: t("৭ দিন", "7 days"), end: addDays(start, 6) },
    { label: t("মাসের শেষ", "Month end"), end: monthEnd(start.slice(0, 7)) },
    { label: t("৩০ দিন", "30 days"), end: addDays(start, 29) },
    { label: t("৫২ সপ্তাহ", "52 weeks"), end: addDays(start, 363) },
  ];

  const dateBox = (id: string, label: string, value: string, set: (v: string) => void) => (
    <label htmlFor={id} className={`${box} relative`}>
      <span className="text-xs text-muted">{label}</span>
      <span className="truncate font-semibold">{dateOf(value, today, lang)}</span>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(e) => e.target.value && set(e.target.value)}
        onClick={(e) => e.currentTarget.showPicker?.()}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );

  return (
    <Sheet title={saved ? t("চ্যালেঞ্জ এডিট", "Edit challenge") : t("নতুন চ্যালেঞ্জ", "New challenge")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (end < start) return setError(t("শেষের তারিখ শুরুর আগে হতে পারে না।", "The end can't come before the start."));
          if (days > MAX_DAYS) return setError(t("চ্যালেঞ্জ এক বছরের বেশি হতে পারে না।", "A challenge can run a year at most."));
          if (kind === "nospend" && !(targetValue && targetValue >= 1 && targetValue <= days))
            return setError(t(`কত দিন খরচ ছাড়া থাকবেন? ১ থেকে ${bn(days, lang)} দিনের মধ্যে দিন।`, `How many days without spending? From 1 to ${days}.`));
          if (kind === "cap" && !(targetValue && targetValue >= 1)) return setError(t("সর্বোচ্চ কত খরচ, তা দিন।", "Enter the most to spend."));
          if (kind === "cap" && !category) return setError(t("একটা খরচের খাত বেছে নিন।", "Pick an expense category."));
          if (kind === "save" && !(stepValue && stepValue >= 1)) return setError(t("প্রথম সপ্তাহে কত রাখবেন, তা দিন।", "Enter what to put aside in week 1."));
          setError("");
          const input: ChallengeInput = {
            id: saved?.id,
            kind,
            name: name.trim() || fallbackName,
            start,
            end,
            target: kind === "save" ? 0 : (targetValue ?? 0),
            category: kind === "cap" ? category : null,
            step: kind === "save" ? stepValue : null,
          };
          startSave(async () => {
            const res = await runOrKeep("saveChallenge", [input], t, {
              done: saved ? t("আপডেট হয়েছে", "Updated") : t("চ্যালেঞ্জ শুরু হলো", "Challenge started"),
              label: saved ? t(`চ্যালেঞ্জ বদল · ${input.name}`, `Challenge change · ${input.name}`) : t(`নতুন চ্যালেঞ্জ · ${input.name}`, `New challenge · ${input.name}`),
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div role="radiogroup" aria-label={t("ধরন", "Kind")} className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
          {CHALLENGE_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              tabIndex={kind === k ? 0 : -1}
              onClick={() => setKind(k)}
              className={`min-h-11 truncate rounded-xl px-1 text-xs ${kind === k ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
            >
              {kinds[k].label}
            </button>
          ))}
        </div>

        <div className={box}>
          <label htmlFor="chName" className="text-xs text-muted">
            {t("নাম (না দিলেও চলবে)", "Name (optional)")}
          </label>
          <input {...focusOnOpen(false)} id="chName" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={fallbackName} className={input} />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {dateBox("chStart", t("শুরু", "Starts"), start, setStart)}
          {dateBox("chEnd", t("শেষ", "Ends"), end, setEnd)}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label={t("কত দিনের", "How long")}>
          {lengths.map((l) => (
            <button key={l.label} type="button" onClick={() => setEnd(l.end)} className={`min-h-9 rounded-full px-3 text-xs font-semibold ${end === l.end ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}>
              {l.label}
            </button>
          ))}
        </div>

        {kind === "nospend" && (
          <div className={box}>
            <label htmlFor="chTarget" className="text-xs text-muted">
              {t(`কত দিন খরচ ছাড়া (${bn(days, lang)} দিনের মধ্যে)`, `Days without spending (of ${days})`)}
            </label>
            <input id="chTarget" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="0" className={input} />
          </div>
        )}

        {kind === "cap" && (
          <div className="grid grid-cols-2 gap-2.5">
            <div className={box}>
              <label htmlFor="chCat" className="text-xs text-muted">
                {t("খাত", "Category")}
              </label>
              <select id="chCat" value={category} onChange={(e) => setCategory(e.target.value)} className={`${input} appearance-none`}>
                {categories.map((n) => (
                  <option key={n} value={n}>
                    {nameIn(n, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div className={box}>
              <label htmlFor="chTarget" className="text-xs text-muted">
                {t("সর্বোচ্চ খরচ (৳)", "At most (৳)")}
              </label>
              <input id="chTarget" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="0" className={input} />
            </div>
          </div>
        )}

        {kind === "save" && (
          <div className={box}>
            <label htmlFor="chStep" className="text-xs text-muted">
              {t("প্রথম সপ্তাহে (৳), তারপর প্রতি সপ্তাহে এতটা বেশি", "Week 1 (৳), then this much more each week")}
            </label>
            <input id="chStep" inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} placeholder="10" className={input} />
          </div>
        )}

        {kind === "save" && stepValue !== null && stepValue > 0 && weeks > 0 && (
          <p className="rounded-2xl bg-pink-50 p-3 text-xs leading-relaxed text-pink-900">
            {t(
              `${bn(weeks, lang)} সপ্তাহে: প্রথম সপ্তাহে ${money(stepValue)}, শেষ সপ্তাহে ${money(stepValue * weeks)}। সব মিলিয়ে জমবে ${money(saveTotal(stepValue, weeks))}।`,
              `${weeks} weeks: ${money(stepValue)} in week 1, ${money(stepValue * weeks)} in the last. ${money(saveTotal(stepValue, weeks))} in all.`,
            )}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="min-h-12 w-full rounded-full bg-brand font-bold text-white disabled:opacity-60">
          {pending ? t("সেভ হচ্ছে…", "Saving…") : saved ? t("সেভ করুন", "Save") : t("শুরু করুন", "Start")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function ChallengesClient(props: import("react").ComponentProps<typeof ChallengesView>) {
  useRememberScreen("challenges", props);
  return <ChallengesShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function ChallengesRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="challenges" fallback={children} view={(props: import("react").ComponentProps<typeof ChallengesView>) => <ChallengesShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function ChallengesShown(props: import("react").ComponentProps<typeof ChallengesView>) {
  return <ChallengesView {...useWaitingItems(props, applyChallenges)} />;
}
