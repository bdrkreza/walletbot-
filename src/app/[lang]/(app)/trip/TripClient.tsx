"use client";

import { ArrowLeft, Check, Flag, HandCoins, Info, Pencil, Plane, Plus, RotateCcw, Trash2, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { usePendingRows, useRowActions } from "@/components/use-pending-rows";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import { catOf } from "@/lib/category-stats";
import { nameIn } from "@/lib/categories";
import { focusOnOpen } from "@/lib/focus";
import { addDays } from "@/lib/challenges";
import { bn, money, shortDate } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import { runOrKeep } from "@/lib/offline-run";
import type { TxRow } from "@/lib/queries";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { keepRunning } from "@/lib/running-trip";
import { ME, MAX_PEOPLE, runningTrip, tripRows, tripSplit, tripSummary, type Trip } from "@/lib/trip";
import { useIsOffline } from "@/lib/use-offline";
import { applyTrips } from "@/lib/waiting-apply";
import { writeTripDues } from "./actions";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

interface Props {
  trips: Trip[];
  rows: TxRow[];
  today: string;
  missing: boolean;
}

/** Travel mode: the trip that is on (or one picked from before), what it cost and who owes whom. */
function TripView({ trips, rows: savedRows, today, missing }: Props) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm, openEntry } = useAppUI();
  const offline = useIsOffline();
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<Trip | "new" | null>(null);
  const [writing, startWriting] = useTransition();

  const running = runningTrip(trips);
  const trip = trips.find((x) => x.id === picked) ?? running;
  const past = trips.filter((x) => x.end !== null);

  // Every trip's days, with what waits on this phone laid over them (a new expense marked a moment ago).
  const from = trips.reduce((m, x) => (x.start < m ? x.start : m), today);
  const to = addDays(trips.reduce((m, x) => (x.end && x.end > m ? x.end : m), today), 1);
  const { rows: all, waiting } = usePendingRows(savedRows, from, to);
  const actions = useRowActions(waiting);
  const rows = useMemo(() => (trip ? tripRows(all, trip) : []), [all, trip]);
  const sum = trip ? tripSummary(rows.map((r) => ({ amount: r.amount, category: catOf(r) })), trip, today) : null;
  const split = trip ? tripSplit(sum!.spent, trip.people) : null;
  const who = (name: string) => (name === ME ? t("আপনি", "You") : name);

  function end(x: Trip) {
    const day = today < x.start ? x.start : today;
    confirm({
      title: t("ট্রিপ শেষ করবেন?", "End the trip?"),
      message: t(`${shortDate(day, lang)} শেষ দিন ধরা হবে। এরপরের খরচে আর #${x.tag} বসবে না।`, `${shortDate(day, lang)} is its last day. New expenses won't get #${x.tag} any more.`),
      confirmLabel: t("হ্যাঁ, শেষ", "Yes, end it"),
      onConfirm: async () => {
        const res = await runOrKeep("endTrip", [x.id, day], t, { label: t(`ট্রিপ শেষ · ${x.name}`, `Trip ended · ${x.name}`), done: t("ট্রিপ শেষ হলো", "Trip ended") });
        if (res.ok) {
          haptic("success");
          setPicked(x.id);
        }
        toast(res.message);
      },
    });
  }

  async function reopen(x: Trip) {
    if (running && running.id !== x.id) return toast(t("আরেকটা ট্রিপ চলছে। আগে সেটা শেষ করুন।", "Another trip is on. End it first."));
    const res = await runOrKeep("reopenTrip", [x.id], t, { label: t(`আবার চালু · ${x.name}`, `On again · ${x.name}`), done: t("ট্রিপ আবার চালু হলো", "Trip is on again") });
    toast(res.message);
  }

  function remove(x: Trip) {
    confirm({
      title: t("ট্রিপ মুছবেন?", "Delete the trip?"),
      message: t(`খরচগুলো মুছবে না, #${x.tag} সহ থেকে যাবে।`, `Its expenses stay, with #${x.tag}.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => {
        const res = await runOrKeep("deleteTrip", [x.id], t, { label: t(`মুছবে · ${x.name}`, `To delete · ${x.name}`), done: t("ট্রিপ মুছে ফেলা হয়েছে", "Trip deleted") });
        if (res.ok) setPicked(null);
        toast(res.message);
      },
    });
  }

  function writeDues(x: Trip) {
    if (offline) return toast(t("দেনা-পাওনায় তুলতে নেট লাগবে।", "Writing dues needs a connection."));
    startWriting(async () => {
      const res = await writeTripDues(x.id);
      haptic(res.ok ? "success" : "error");
      toast(res.message);
    });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("ভ্রমণ", "Travel")}</h2>
          <p className="text-xs text-slate-500">{t("ট্রিপ চালু রাখলে সব খরচ এক জায়গায়", "While a trip is on, its spending in one place")}</p>
        </div>
        {!running && (
          <button type="button" onClick={() => setEditing("new")} disabled={missing} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-50">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t("ট্রিপ শুরু", "Start a trip")}
          </button>
        )}
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {!trip && !missing && (
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
            <Plane className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("কোনো ট্রিপ চলছে না", "No trip on")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "বেড়াতে যাওয়ার আগে ট্রিপ শুরু করুন। যতদিন চালু, প্রতিটা নতুন খরচে ট্রিপের #ট্যাগ বসবে: বাস, হোটেল, খাওয়া সব এক জায়গায় গোনা হবে। সাথে যারা গেছে তাদের নাম দিলে শেষে মাথাপিছু খরচ আর কে কাকে কত দেবে, তা দেখাবে।",
              "Start a trip before you go. While it is on, every new expense gets the trip's #tag: bus, hotel and food counted in one place. Add who went with you, and at the end you'll see the cost per head and who owes whom.",
            )}
          </p>
        </div>
      )}

      {trip && sum && split && (
        <>
          <section className="rounded-3xl border border-sky-200 bg-sky-50 p-4" aria-label={trip.name}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                  <Plane className="h-4 w-4" aria-hidden="true" />
                  {trip.end === null ? t("ট্রিপ চলছে", "Trip on") : t("শেষ হওয়া ট্রিপ", "Ended trip")}
                </p>
                <p className="mt-0.5 truncate text-base font-bold text-slate-900">{trip.name}</p>
                <p className="text-[11px] text-slate-600">
                  {trip.end === null
                    ? t(`${shortDate(trip.start, lang)} থেকে · ${bn(sum.days, lang)} দিন`, `Since ${shortDate(trip.start, lang)} · ${sum.days} days`)
                    : t(`${shortDate(trip.start, lang)} – ${shortDate(trip.end, lang)} · ${bn(sum.days, lang)} দিন`, `${shortDate(trip.start, lang)} – ${shortDate(trip.end, lang)} · ${sum.days} days`)}
                  {` · #${trip.tag}`}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(trip)} aria-label={t("ট্রিপ বদলান", "Edit the trip")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600">
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="font-num mt-3 text-3xl font-extrabold text-slate-900">{money(sum.spent)}</p>
            <p className="text-[11px] text-slate-600">{t(`আপনার খরচ · দিনে গড়ে ${money(sum.perDay)}`, `You spent · ${money(sum.perDay)} a day`)}</p>
            {trip.budget !== null && sum.left !== null && (
              <div className="mt-3">
                <div className="h-2 overflow-hidden rounded-full bg-white" aria-hidden="true">
                  <div className={`h-full rounded-full ${sum.left < 0 ? "bg-rose-500" : "bg-sky-500"}`} style={{ width: `${Math.min(100, Math.round((sum.spent / trip.budget) * 100))}%` }} />
                </div>
                <p className={`mt-1 text-[11px] font-semibold ${sum.left < 0 ? "text-rose-600" : "text-slate-600"}`}>
                  {sum.left < 0
                    ? t(`বাজেট ${money(trip.budget)} ছাড়িয়ে ${money(-sum.left)} বেশি`, `${money(-sum.left)} over the ${money(trip.budget)} budget`)
                    : t(`বাজেট ${money(trip.budget)} · বাকি ${money(sum.left)}`, `Budget ${money(trip.budget)} · ${money(sum.left)} left`)}
                </p>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {trip.end === null ? (
                <>
                  <button type="button" onClick={() => openEntry("expense")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-2 text-xs font-bold text-white">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t("খরচ লিখুন", "Add expense")}
                  </button>
                  <button type="button" onClick={() => end(trip)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-slate-800">
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    {t("ট্রিপ শেষ", "End trip")}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => reopen(trip)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-slate-800">
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {t("আবার চালু", "Turn on again")}
                  </button>
                  <button type="button" onClick={() => remove(trip)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-xs font-bold text-rose-600">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {t("মুছুন", "Delete")}
                  </button>
                </>
              )}
            </div>
            {trip.end === null && (
              <p className="mt-2 text-[11px] leading-relaxed text-sky-800">
                {t(`নতুন খরচে #${trip.tag} নিজে বসে যাবে। কোনোটা ট্রিপের না হলে খরচ লেখার সময় ট্যাগটা সরিয়ে দিন।`, `New expenses get #${trip.tag} by themselves. For one that isn't the trip's, take the tag off as you write it.`)}
              </p>
            )}
          </section>

          {sum.byCategory.length > 0 && (
            <section>
              <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("কোন খাতে কত", "By category")}</h3>
              <div className={`${CARD} divide-y divide-slate-100`}>
                {sum.byCategory.map((c) => (
                  <div key={c.name} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{nameIn(c.name, lang)}</span>
                    <span className="text-[11px] text-slate-500">{bn(Math.round((c.amount / (sum.spent || 1)) * 100), lang)}%</span>
                    <span className="font-num w-24 shrink-0 text-right text-sm font-bold text-slate-900">{money(c.amount)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <h3 className="flex items-center gap-1 text-xs font-bold text-slate-500">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {t("ভাগাভাগি", "Split")}
              </h3>
              <button type="button" onClick={() => setEditing(trip)} className="min-h-11 px-1 text-xs font-bold text-emerald-700">
                {trip.people.length ? t("সাথের লোক বদলান", "Change people") : t("সাথের লোক যোগ করুন", "Add people")}
              </button>
            </div>
            {trip.people.length === 0 ? (
              <p className={`${CARD} p-4 text-xs leading-relaxed text-slate-500`}>
                {t("একা গেলে এখানে কিছু লাগবে না। বন্ধু বা পরিবারের কেউ সাথে থাকলে তাদের নাম আর তারা নিজেরা কত দিয়েছে লিখুন: মাথাপিছু খরচ আর কে কাকে দেবে, তা হিসাব হবে।", "Alone, nothing is needed here. With friends or family, add their names and what each paid: the cost per head and who owes whom are worked out.")}
              </p>
            ) : (
              <div className={CARD}>
                <div className="grid grid-cols-2 gap-px bg-slate-100">
                  <div className="bg-white px-4 py-3">
                    <p className="text-[11px] text-slate-500">{t(`মোট খরচ (${bn(split.people.length, lang)} জন)`, `Total (${split.people.length} people)`)}</p>
                    <p className="font-num text-base font-extrabold text-slate-900">{money(split.total)}</p>
                  </div>
                  <div className="bg-white px-4 py-3">
                    <p className="text-[11px] text-slate-500">{t("মাথাপিছু", "Per head")}</p>
                    <p className="font-num text-base font-extrabold text-slate-900">{money(split.perHead)}</p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {split.people.map((p) => (
                    <div key={p.name} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{who(p.name)}</span>
                        <span className="font-num block text-[11px] text-slate-500">{t(`দিয়েছে ${money(p.paid)}`, `Paid ${money(p.paid)}`)}</span>
                      </span>
                      <span className={`font-num shrink-0 text-right text-xs font-bold ${p.balance > 0.5 ? "text-emerald-700" : p.balance < -0.5 ? "text-rose-600" : "text-slate-500"}`}>
                        {p.balance > 0.5 ? t(`পাবে ${money(p.balance)}`, `Gets ${money(p.balance)}`) : p.balance < -0.5 ? t(`দেবে ${money(-p.balance)}`, `Owes ${money(-p.balance)}`) : t("সমান", "Even")}
                      </span>
                    </div>
                  ))}
                </div>
                {split.settle.length > 0 && (
                  <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
                    <p className="text-[11px] font-bold text-slate-500">{trip.end === null ? t("এখন শেষ হলে", "If it ended now") : t("কে কাকে দেবে", "Who pays whom")}</p>
                    <ul className="mt-1 space-y-1">
                      {split.settle.map((s) => (
                        <li key={`${s.from}>${s.to}`} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                          <span className="min-w-0 truncate">
                            {who(s.from)} → {who(s.to)}
                          </span>
                          <span className="font-num shrink-0 font-bold text-slate-900">{money(s.amount)}</span>
                        </li>
                      ))}
                    </ul>
                    {trip.end !== null &&
                      split.dues.length > 0 &&
                      (trip.duesOn ? (
                        <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {t(`${shortDate(trip.duesOn, lang)} দেনা-পাওনায় তোলা হয়েছে`, `Written as dues on ${shortDate(trip.duesOn, lang)}`)}
                        </p>
                      ) : (
                        <button type="button" disabled={writing} onClick={() => writeDues(trip)} className="mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-60">
                          <HandCoins className="h-4 w-4" aria-hidden="true" />
                          {writing ? t("তোলা হচ্ছে…", "Writing…") : t("আপনার লেনদেন দেনা-পাওনায় তুলুন", "Write yours as dues")}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t(`ট্রিপের খরচ (${bn(rows.length, lang)})`, `The trip's expenses (${rows.length})`)}</h3>
            {rows.length === 0 ? (
              <p className={`${CARD} p-4 text-xs text-slate-500`}>{t(`এখনও কিছু লেখা হয়নি। #${trip.tag} দেওয়া খরচ এখানে আসবে।`, `Nothing yet. Expenses with #${trip.tag} come here.`)}</p>
            ) : (
              <div className={`${CARD} divide-y divide-slate-100`}>
                {rows.map((r) => (
                  <SwipeRow key={r.id} onEdit={() => actions.edit(r)} onDelete={() => actions.remove(r)}>
                    <button type="button" onClick={() => actions.edit(r)} className="flex w-full items-center gap-3 bg-white px-4 py-3 text-left">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.category?.color ?? "#94a3b8" }} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{r.note || nameIn(catOf(r), lang)}</span>
                        <span className="block text-[11px] text-slate-500">
                          {nameIn(catOf(r), lang)} · {shortDate(r.occurred_on, lang)}
                        </span>
                      </span>
                      <span className="font-num shrink-0 text-sm font-bold text-slate-900">{money(r.amount)}</span>
                    </button>
                  </SwipeRow>
                ))}
              </div>
            )}
          </section>

          {picked && picked !== running?.id && (
            <button type="button" onClick={() => setPicked(null)} className="min-h-11 w-full rounded-2xl bg-slate-100 text-xs font-bold text-slate-700">
              {running ? t("চলতি ট্রিপে ফিরুন", "Back to the trip on") : t("বন্ধ করুন", "Close")}
            </button>
          )}
        </>
      )}

      {past.length > 0 && (
        <section>
          <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("আগের ট্রিপ", "Earlier trips")}</h3>
          <div className={`${CARD} divide-y divide-slate-100`}>
            {past.map((x) => {
              const spent = tripRows(all, x).reduce((s, r) => s + r.amount, 0);
              return (
                <button key={x.id} type="button" onClick={() => setPicked(x.id)} aria-current={trip?.id === x.id ? "true" : undefined} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${trip?.id === x.id ? "bg-sky-50" : "bg-white"}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{x.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {shortDate(x.start, lang)} – {shortDate(x.end!, lang)}
                      {x.people.length ? t(` · ${bn(x.people.length + 1, lang)} জন`, ` · ${x.people.length + 1} people`) : ""}
                    </span>
                  </span>
                  <span className="font-num shrink-0 text-sm font-bold text-slate-700">{money(spent)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "আপনি যা দিয়েছেন, তা আপনার খরচেই থাকে। দেনা-পাওনায় তোলা ভাগে কোনো ওয়ালেট বদলায় না; টাকা ফেরত এলে যে ওয়ালেটে আসে, তা মিটিয়ে দেওয়ার সময় বেছে নিন।",
          "What you paid stays in your spending. Shares written as dues move no wallet; when the money comes back, pick its wallet as you settle it.",
        )}
      </p>

      {editing && (
        <TripSheet
          key={editing === "new" ? "new" : editing.id}
          trip={editing === "new" ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={(m, id) => {
            setEditing(null);
            if (id) setPicked(null);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

function TripSheet({ trip, today, onClose, onSaved }: { trip: Trip | null; today: string; onClose: () => void; onSaved: (m: string, newId?: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [name, setName] = useState(trip?.name ?? "");
  const [start, setStart] = useState(trip?.start ?? today);
  const [budget, setBudget] = useState(trip?.budget ? String(trip.budget) : "");
  const [people, setPeople] = useState<{ name: string; paid: string }[]>(trip?.people.map((p) => ({ name: p.name, paid: p.paid ? String(p.paid) : "" })) ?? []);
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";
  const setPerson = (i: number, part: Partial<{ name: string; paid: string }>) => setPeople((all) => all.map((p, j) => (j === i ? { ...p, ...part } : p)));

  return (
    <Sheet title={trip ? t("ট্রিপ বদলান", "Edit the trip") : t("নতুন ট্রিপ", "New trip")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setError(t("ট্রিপের নাম দিন।", "Name the trip."));
          if (trip?.end && start > trip.end) return setError(t("শুরু শেষের পরে হতে পারে না।", "It can't start after it ended."));
          const b = budget.trim() ? parseAmountInput(budget) : null;
          if (budget.trim() && !(b && b > 0)) return setError(t("বাজেটটা ঠিক নয়।", "Check the budget."));
          const list = people.filter((p) => p.name.trim()).map((p) => ({ name: p.name.trim(), paid: parseAmountInput(p.paid) ?? 0 }));
          setError("");
          const clientId = trip ? undefined : crypto.randomUUID();
          startSave(async () => {
            const res = await runOrKeep("saveTrip", [{ id: trip?.id, name: name.trim(), start, budget: b, people: list }], t, {
              done: trip ? t("আপডেট হয়েছে", "Updated") : t("ট্রিপ শুরু হলো: নতুন খরচ এই ট্রিপে যাবে", "Trip started: new expenses go on it"),
              label: t(`ট্রিপ · ${name.trim()}`, `Trip · ${name.trim()}`),
            });
            if (res.ok) {
              if (!trip) haptic("success");
              onSaved(res.message, clientId);
            } else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className={box}>
          <label htmlFor="tpName" className="text-xs text-muted">
            {t("কোথায় যাচ্ছেন", "Where to")}
          </label>
          <input {...focusOnOpen(!trip)} id="tpName" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t("যেমন: কক্সবাজার", "e.g. Cox's Bazar")} className={input} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <label htmlFor="tpStart" className={`${box} relative`}>
            <span className="text-xs text-muted">{t("শুরু", "Starts")}</span>
            <span className="truncate font-semibold">{shortDate(start, lang)}</span>
            <input id="tpStart" type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
          <div className={box}>
            <label htmlFor="tpBudget" className="text-xs text-muted">
              {t("বাজেট (ঐচ্ছিক)", "Budget (optional)")}
            </label>
            <input id="tpBudget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="0" className={`${input} font-num`} />
          </div>
        </div>

        <div>
          <p className="mb-1 px-1 text-xs text-muted">{t("সাথে কে কে (আপনি বাদে), আর তারা নিজেরা কত দিয়েছে", "Who went with you, and what each paid themselves")}</p>
          <div className="space-y-2">
            {people.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={p.name}
                  onChange={(e) => setPerson(i, { name: e.target.value })}
                  maxLength={60}
                  aria-label={t(`${bn(i + 1, lang)} নম্বর জনের নাম`, `Person ${i + 1}'s name`)}
                  placeholder={t("নাম", "Name")}
                  className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-card px-3 text-sm font-semibold outline-none focus:border-brand"
                />
                <input
                  value={p.paid}
                  onChange={(e) => setPerson(i, { paid: e.target.value })}
                  inputMode="decimal"
                  aria-label={t(`${p.name || "এই জন"} কত দিয়েছে`, `What ${p.name || "they"} paid`)}
                  placeholder={t("দিয়েছে", "Paid")}
                  className="font-num h-12 w-28 rounded-2xl border border-line bg-card px-3 text-sm font-semibold outline-none focus:border-brand"
                />
                <button type="button" onClick={() => setPeople((all) => all.filter((_, j) => j !== i))} aria-label={t("বাদ দিন", "Remove")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          {people.length < MAX_PEOPLE && (
            <button type="button" onClick={() => setPeople((all) => [...all, { name: "", paid: "" }])} className="mt-1 inline-flex min-h-11 items-center gap-1 px-1 text-xs font-bold text-emerald-700">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t("একজন যোগ করুন", "Add a person")}
            </button>
          )}
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={saving} className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full bg-brand font-bold text-white disabled:opacity-60">
          <Check className="h-4 w-4" aria-hidden="true" />
          {saving ? t("সেভ হচ্ছে…", "Saving…") : trip ? t("সেভ করুন", "Save") : t("ট্রিপ শুরু করুন", "Start the trip")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function TripClient(props: Props) {
  useRememberScreen("trip", props);
  const shown = useWaitingItems(props, applyTrips);
  // The trip on, as the server has it (with what waits here): new expenses on this phone follow it.
  const on = runningTrip(shown.trips);
  useEffect(() => {
    if (!props.missing) keepRunning(on ? { id: on.id, name: on.name, tag: on.tag, start: on.start } : null);
  }, [on, props.missing]);
  return <TripView {...shown} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function TripRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="trip" fallback={children} view={(props: Props) => <TripShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function TripShown(props: Props) {
  return <TripView {...useWaitingItems(props, applyTrips)} />;
}
