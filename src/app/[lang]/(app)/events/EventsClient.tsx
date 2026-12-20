"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, CalendarHeart, Hash, Pencil, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { byCategory, eventRows, type EventBudget } from "@/lib/events";
import type { TxRow } from "@/lib/queries";
import { useLocalRange } from "@/lib/use-local-entries";
import { usePendingRows } from "@/components/use-pending-rows";
import { bn, money, shortDate } from "@/lib/format";
import { runOrKeep } from "@/lib/offline-run";
import { focusOnOpen } from "@/lib/focus";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyEvents } from "@/lib/waiting-apply";

export interface EventView extends EventBudget {
  spent: number;
  count: number;
  cats: { name: string; amount: number }[];
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const NO_ROWS: TxRow[] = [];

/**
 * What each occasion has spent, worked out on the phone from its copy of the entries
 * (lib/use-local-entries) with those waiting to be sent laid over them, so an entry made just now
 * counts at once; the server's figures until the copy is ready.
 */
function useSpentNow(events: EventView[], today: string): EventView[] {
  const from = events.reduce((m, e) => (e.startOn < m ? e.startOn : m), events[0]?.startOn ?? today);
  const last = events.reduce((m, e) => (e.endOn > m ? e.endOn : m), events[0]?.endOn ?? today);
  const to = nextDay(last);
  const local = useLocalRange(from, to, events);
  const { rows } = usePendingRows(local ?? NO_ROWS, from, to);
  return useMemo(() => {
    if (!local) return events;
    return events.map((e) => {
      const mine = eventRows(e, rows);
      return { ...e, spent: mine.reduce((s, r) => s + r.amount, 0), count: mine.length, cats: byCategory(mine).slice(0, 4) };
    });
  }, [events, local, rows]);
}

const nextDay = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

function EventsView({ events: given, missing, today }: { events: EventView[]; missing: boolean; today: string }) {
  const events = useSpentNow(given, today);
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<EventView | "new" | null>(null);

  function remove(e: EventView) {
    confirm({
      title: t("বাজেট মুছবেন?", "Delete this budget?"),
      message: t(`"${e.name}" মুছে যাবে। খরচের হিসাব থেকে কিছু মুছবে না।`, `"${e.name}" will be deleted. No entries are deleted.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteEvent", [e.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${e.name}`, `To delete · ${e.name}`) })).message),
    });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/budget" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("বাজেট", "Budget")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("উৎসব ও ইভেন্ট বাজেট", "Event budgets")}</h2>
        <p className="text-xs text-slate-500">{t("ঈদ, বিয়ে, ভ্রমণ: কয়েক দিনের জন্য আলাদা বাজেট", "Eid, a wedding, a trip: a budget for a few days")}</p>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {events.length === 0 ? (
        <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-8 text-center">
          <CalendarHeart className="mx-auto mb-2 h-9 w-9 text-slate-300" />
          <p className="text-xs font-bold text-slate-700">{t("কোনো ইভেন্ট বাজেট নেই", "No event budgets")}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{t("যেমন: ঈদের কেনাকাটা ৳২০,০০০, ঈদের আগের ১০ দিন", "For example: ৳20,000 for Eid shopping, the 10 days before Eid")}</p>
        </div>
      ) : (
        events.map((e) => {
          const pct = (e.spent / e.budget) * 100;
          const left = e.budget - e.spent;
          const upcoming = today < e.startOn;
          const over = today > e.endOn;
          const daysLeft = upcoming || over ? 0 : daysBetween(today, e.endOn) + 1;
          const tone = pct > 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-emerald-600";
          const search = new URLSearchParams({ from: e.startOn, to: e.endOn < today ? e.endOn : today, kind: "expense" });
          if (e.tag) search.set("q", `#${e.tag}`);
          if (e.categories.length === 1) search.set("cat", e.categories[0]);
          return (
            <article key={e.id} className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pink-50 text-pink-600" aria-hidden="true">
                  <CalendarHeart className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold text-slate-900">{e.name}</h3>
                  <p className="text-[11px] text-slate-500">
                    {shortDate(e.startOn, lang)} – {shortDate(e.endOn, lang)}
                    {e.tag && (
                      <span className="ml-1 inline-flex items-center font-semibold text-slate-600">
                        · <Hash className="mx-0.5 h-3 w-3" aria-hidden="true" />
                        {e.tag}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {e.categories.length === 0 ? t("সব খাত", "All categories") : e.categories.map((c) => nameIn(c, lang)).join(", ")}
                  </p>
                </div>
                <span className="font-num shrink-0 text-lg font-extrabold text-slate-900">{bn(Math.floor(pct), lang)}%</span>
              </div>

              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.floor(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={e.name}>
                <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>

              <p className="font-num mt-2 text-[11px] text-slate-500">
                {money(e.spent)} / {money(e.budget)} ·{" "}
                {left < 0 ? (
                  <span className="font-bold text-rose-600">{t(`${money(-left)} বেশি খরচ`, `${money(-left)} over`)}</span>
                ) : (
                  t(`${money(left)} বাকি`, `${money(left)} left`)
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {upcoming
                  ? t(`${bn(daysBetween(today, e.startOn))} দিন পরে শুরু`, `Starts in ${daysBetween(today, e.startOn)} days`)
                  : over
                    ? t("শেষ হয়েছে", "Ended")
                    : left > 0
                      ? t(`${bn(daysLeft)} দিন বাকি · দিনে ${money(Math.floor(left / daysLeft))} করে খরচ করা যায়`, `${daysLeft} days left · ${money(Math.floor(left / daysLeft))} a day to stay within`)
                      : t(`${bn(daysLeft)} দিন বাকি`, `${daysLeft} days left`)}
              </p>

              {e.cats.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {e.cats.map((c) => (
                    <li key={c.name} className="flex justify-between text-[11px]">
                      <span className="text-slate-600">{nameIn(c.name, lang)}</span>
                      <span className="font-num font-bold text-slate-800">{money(c.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 flex items-center gap-2">
                {!upcoming && (
                  <Link
                    href={`/search?${search}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                  >
                    <Search className="h-3.5 w-3.5" /> {t(`${bn(e.count)}টি খরচ দেখুন`, `See ${e.count} expenses`)}
                  </Link>
                )}
                <button type="button" onClick={() => setEditing(e)} aria-label={t("এডিট", "Edit")} className="ml-auto rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => remove(e)} aria-label={t("মুছুন", "Delete")} className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          );
        })
      )}

      <div className="pointer-events-none sticky bottom-4 z-10 flex justify-end">
        <button
          type="button"
          disabled={missing}
          onClick={() => setEditing("new")}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          {t("নতুন বাজেট", "New budget")}
        </button>
      </div>

      {editing && (
        <EventSheet
          event={editing === "new" ? null : editing}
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

const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

function EventSheet({ event, today, onClose, onSaved }: { event: EventView | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const [name, setName] = useState(event?.name ?? "");
  const [budget, setBudget] = useState(event ? String(event.budget) : "");
  const [startOn, setStartOn] = useState(event?.startOn ?? today);
  const [endOn, setEndOn] = useState(event?.endOn ?? addDays(today, 9));
  const [cats, setCats] = useState<string[]>(event?.categories ?? []);
  const [tag, setTag] = useState(event?.tag ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const chip = (on: boolean) =>
    `rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition ${on ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-200"}`;

  return (
    <Sheet title={event ? t("বাজেট বদলান", "Edit budget") : t("নতুন ইভেন্ট বাজেট", "New event budget")} onClose={onClose}>
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const value = parseAmountInput(budget);
          if (value === null || !Number.isFinite(value) || value <= 0) return setError(t("বাজেটের অঙ্ক দিন।", "Enter the budget amount."));
          start(async () => {
            const res = await runOrKeep("saveEvent", [{ id: event?.id, name, budget: value, startOn, endOn, categories: cats, tag }], t, {
              label: event ? t(`বাজেট বদল · ${name}`, `Budget change · ${name}`) : t(`নতুন বাজেট · ${name}`, `New budget · ${name}`),
              amount: value,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-3 p-5"
      >
        <label className="block text-xs font-bold text-slate-700">
          {t("কিসের জন্য?", "What for?")}
          <input {...focusOnOpen(!event)} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t("যেমন: ঈদুল আযহা", "e.g. Eid")} className={`${field} mt-1`} />
        </label>
        <label className="block text-xs font-bold text-slate-700">
          {t("বাজেট", "Budget")}
          <input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="20000" className={`${field} font-num mt-1`} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-bold text-slate-700">
            {t("শুরু", "From")}
            <input type="date" value={startOn} onChange={(e) => e.target.value && setStartOn(e.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            {t("শেষ", "To")}
            <input type="date" value={endOn} min={startOn} onChange={(e) => e.target.value && setEndOn(e.target.value)} className={`${field} mt-1`} />
          </label>
        </div>
        <div>
          <span className="text-xs font-bold text-slate-700">{t("কোন খাতের খরচ ধরবে?", "Which categories count?")}</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={cats.length === 0} onClick={() => setCats([])} className={chip(cats.length === 0)}>
              {t("সব খাত", "All")}
            </button>
            {catalog.names("expense").map((c) => {
              const on = cats.includes(c);
              return (
                <button key={c} type="button" aria-pressed={on} onClick={() => setCats(on ? cats.filter((x) => x !== c) : [...cats, c])} className={chip(on)}>
                  {nameIn(c, lang)}
                </button>
              );
            })}
          </div>
        </div>
        <label className="block text-xs font-bold text-slate-700">
          {t("শুধু এই #ট্যাগের খরচ (না দিলেও চলবে)", "Only entries with this #tag (optional)")}
          <input value={tag} maxLength={41} onChange={(e) => setTag(e.target.value)} placeholder={t("#ঈদ", "#eid")} className={`${field} mt-1`} />
        </label>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60">
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function EventsClient(props: import("react").ComponentProps<typeof EventsView>) {
  useRememberScreen("events", props);
  return <EventsShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function EventsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="events" fallback={children} view={(props: import("react").ComponentProps<typeof EventsView>) => <EventsShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function EventsShown(props: import("react").ComponentProps<typeof EventsView>) {
  return <EventsView {...useWaitingItems(props, applyEvents)} />;
}
