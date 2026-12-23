"use client";

import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Crown, Info, KeyRound, LogOut, Plus, Share2, Trash2, UserMinus, Users } from "lucide-react";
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
import { focusOnOpen } from "@/lib/focus";
import { bn, currentMonth, money, monthLabel, shiftMonth, shortDate } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import { cleanCode, INVITE_HOURS, ledgerCategories, ledgerMonth, MAX_MEMBERS, type LedgerEntry, type LedgerMember } from "@/lib/ledger";
import { enqueue } from "@/lib/offline-queue";
import { onlineOnly, runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { shareText } from "@/lib/share";
import { applyFamily } from "@/lib/waiting-apply";
import { WALLETS, walletLabel, type WalletId } from "@/lib/wallets";
import type { EntryInput } from "../entry-actions";
import { createLedger, deleteLedger, joinLedger, makeInvite, removeMember } from "./actions";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

interface Ledger {
  id: string;
  name: string;
  owner: string;
}
type Member = LedgerMember & { ledger: string };
interface Invite {
  ledger: string;
  code: string;
  expires: string;
}

interface Props {
  me: string;
  ledgers: Ledger[];
  members: Member[];
  invites: Invite[];
  entries: LedgerEntry[];
  today: string;
  missing: boolean;
}

/**
 * The family's shared ledger: household expenses a few accounts write in one list, what each paid
 * this month, the equal share and who should pay whom. Only this list is shared: every account's
 * own entries stay its own.
 */
function FamilyView({ me, ledgers, members, invites, entries, today, missing }: Props) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [picked, setPicked] = useState<string | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const [starting, setStarting] = useState<"new" | "join" | null>(null);
  const [adding, setAdding] = useState(false);
  const [, startWork] = useTransition();
  const ledger = ledgers.find((l) => l.id === picked) ?? ledgers[0] ?? null;

  const head = (
    <>
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("যৌথ খাতা", "Shared ledger")}</h2>
          <p className="text-xs text-slate-500">{t("পরিবারের খরচ একসাথে, যার যার হিসাব যার যার", "Household spending together; your own stays yours")}</p>
        </div>
        {ledger && (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t("খরচ লিখুন", "Add")}
          </button>
        )}
      </div>
    </>
  );

  const sheets = (
    <>
      {starting && (
        <StartSheet
          mode={starting}
          onClose={() => setStarting(null)}
          onDone={(m, id) => {
            setStarting(null);
            if (id) setPicked(id);
            haptic("success");
            toast(m);
          }}
        />
      )}
      {adding && ledger && (
        <AddSheet
          ledger={ledger}
          today={today}
          onClose={() => setAdding(false)}
          onSaved={(m) => {
            setAdding(false);
            toast(m);
          }}
        />
      )}
    </>
  );

  if (!ledger) {
    return (
      <div className="space-y-4 px-4 pb-24 pt-3">
        {head}
        {missing && (
          <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
            {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
          </p>
        )}
        <div className={`${CARD} p-6 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <Users className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-900">{t("পরিবারের খরচ একসাথে লিখুন", "Write household spending together")}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t(
              "একটা যৌথ খাতা খুলে পরিবারের অন্যদের কোড দিন। বাজার, বিল, ভাড়ার মতো খরচ সবাই এক জায়গায় লিখবেন: কে কত দিলেন আর সমান ভাগে কে কাকে কত দেবেন, তা দেখাবে। আপনার নিজের হিসাব কেউ দেখবে না।",
              "Make a shared ledger and give the others a code. Everyone writes household costs (groceries, bills, rent) in one place: it shows who paid what and who owes whom when split equally. Nobody sees your own entries.",
            )}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStarting("new")} className="min-h-12 rounded-2xl bg-emerald-600 text-sm font-bold text-white">
              {t("নতুন খাতা খুলুন", "Make a ledger")}
            </button>
            <button type="button" onClick={() => setStarting("join")} className="min-h-12 rounded-2xl bg-slate-100 text-sm font-bold text-slate-800">
              {t("কোড দিয়ে যোগ দিন", "Join with a code")}
            </button>
          </div>
        </div>
        {sheets}
      </div>
    );
  }

  const people = members.filter((m) => m.ledger === ledger.id);
  const mine = entries.filter((e) => e.ledger === ledger.id);
  const owner = ledger.owner === me;
  const invite = invites.find((i) => i.ledger === ledger.id) ?? null;
  const nameOf = (user: string) => (user === me ? t("আপনি", "You") : (people.find((p) => p.user === user)?.name ?? t("আগের সদস্য", "Former member")));
  const sum = ledgerMonth(mine, people, month);
  const cats = ledgerCategories(mine, month);
  const list = mine.filter((e) => e.date.startsWith(month));
  const atNow = month >= currentMonth();

  function removeEntry(e: LedgerEntry) {
    confirm({
      title: t("যৌথ খাতা থেকে মুছবেন?", "Delete from the shared ledger?"),
      message: t("নিজের হিসাবেও লিখে থাকলে সেটা থেকে যাবে; দরকারে হোম থেকে মুছুন।", "If you also wrote it in your own entries, that stays; delete it from Home if need be."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteLedgerEntry", [e.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`যৌথ খাতা থেকে মুছবে · ${money(e.amount)}`, `To delete · ${money(e.amount)}`) })).message),
    });
  }

  function newCode() {
    startWork(async () => {
      const res = await onlineOnly(t, () => makeInvite(ledger!.id));
      toast(res.message);
    });
  }

  function shareCode(code: string) {
    void shareText(
      t(
        `আমার ওয়ালেট অ্যাপের যৌথ খাতা "${ledger!.name}"-এ যোগ দিন: যৌথ খাতা → কোড দিয়ে যোগ দিন → ${code} (${bn(INVITE_HOURS, lang)} ঘণ্টা চলবে, একবারই)`,
        `Join the shared ledger "${ledger!.name}" in the wallet app: Shared ledger → Join with a code → ${code} (works for ${INVITE_HOURS} hours, once)`,
      ),
      t("যৌথ খাতার কোড", "Shared ledger code"),
    ).then((r) => r === "copied" && toast(t("কপি হয়েছে", "Copied")));
  }

  function takeOut(m: Member) {
    const self = m.user === me;
    confirm({
      title: self ? t("খাতা ছেড়ে দেবেন?", "Leave this ledger?") : t(`${m.name}-কে সরাবেন?`, `Remove ${m.name}?`),
      message: self
        ? t("এই খাতার কিছু আর দেখতে পাবেন না। আবার যোগ দিতে নতুন কোড লাগবে।", "You won't see this ledger any more. Joining again needs a new code.")
        : t("উনি এই খাতা আর দেখতে পাবেন না। ওনার লেখা খরচগুলো থেকে যাবে।", "They won't see this ledger any more. What they wrote stays."),
      confirmLabel: self ? t("হ্যাঁ, ছেড়ে দিন", "Yes, leave") : t("হ্যাঁ, সরান", "Yes, remove"),
      onConfirm: async () => {
        const res = await onlineOnly(t, () => removeMember(ledger!.id, m.user));
        toast(res.message);
        if (res.ok && self) setPicked(null);
      },
    });
  }

  function dropLedger() {
    confirm({
      title: t("পুরো খাতা মুছবেন?", "Delete the whole ledger?"),
      message: t(`"${ledger!.name}" আর এর সব খরচ সবার জন্য মুছে যাবে। নিজের হিসাবে লেখা খরচগুলো থাকবে।`, `"${ledger!.name}" and everything in it goes, for everyone. Entries written in your own accounts stay.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => {
        const res = await onlineOnly(t, () => deleteLedger(ledger!.id));
        toast(res.message);
        if (res.ok) {
          haptic("delete");
          setPicked(null);
        }
      },
    });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      {head}

      {ledgers.length > 1 && (
        <div role="radiogroup" aria-label={t("খাতা", "Ledger")} className="flex flex-wrap gap-1.5" onKeyDown={(e) => radioKeys(e)}>
          {ledgers.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={l.id === ledger.id}
              tabIndex={l.id === ledger.id ? 0 : -1}
              onClick={() => setPicked(l.id)}
              className={`min-h-9 rounded-full px-3 text-xs font-semibold ${l.id === ledger.id ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-700"}`}
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-violet-600 via-violet-700 to-indigo-800 p-5 text-white shadow-lg shadow-violet-700/20">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={t("আগের মাস", "Previous month")} className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <p className="min-w-0 truncate text-xs font-medium text-violet-100">
            {ledger.name} · {monthLabel(month, lang)}
          </p>
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={atNow}
            aria-label={t("পরের মাস", "Next month")}
            className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <p className="font-num mt-1 text-3xl font-extrabold tracking-tight">{money(sum.total)}</p>
        <p className="text-xs text-violet-100">
          {t(`সমান ভাগে প্রত্যেকের ${money(sum.share)} (${bn(sum.people.length, lang)} জন)`, `${money(sum.share)} each when split equally (${sum.people.length})`)}
        </p>
        <div className="mt-3 space-y-1.5">
          {sum.people.map((p) => (
            <div key={p.user} className="flex items-center gap-2 text-xs">
              <span className="w-20 shrink-0 truncate">{nameOf(p.user)}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <span className="block h-full rounded-full bg-white" style={{ width: `${sum.total > 0 ? Math.round((p.paid / sum.total) * 100) : 0}%` }} />
              </span>
              <span className="font-num w-20 shrink-0 text-right font-bold">{money(p.paid)}</span>
            </div>
          ))}
        </div>
      </section>

      {sum.settle.length > 0 && (
        <section className={`${CARD} divide-y divide-slate-100`}>
          <h3 className="px-4 pb-2 pt-3.5 text-sm font-bold text-slate-900">{t("সমান করতে", "To even it out")}</h3>
          {sum.settle.map((s) => (
            <p key={`${s.from}-${s.to}`} className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700">
              <span className="min-w-0 truncate font-semibold">{nameOf(s.from)}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label={t("দেবেন", "pays")} />
              <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(s.to)}</span>
              <span className="font-num shrink-0 font-bold text-slate-900">{money(s.amount)}</span>
            </p>
          ))}
        </section>
      )}

      {cats.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label={t("খাত অনুযায়ী", "By category")}>
          {cats.map((c) => (
            <span key={c.category} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
              {nameIn(c.category, lang)} · <span className="font-num">{money(c.amount)}</span>
            </span>
          ))}
        </div>
      )}

      {list.length > 0 ? (
        <section className={`${CARD} divide-y divide-slate-100`}>
          {list.map((e) => {
            const row = (
              <div className="flex items-center gap-3 bg-white px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">{e.note || nameIn(e.category, lang)}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {nameOf(e.user)} · {e.note ? `${nameIn(e.category, lang)} · ` : ""}
                    {shortDate(e.date, lang)}
                  </span>
                </span>
                <span className="font-num shrink-0 text-sm font-bold text-slate-900">{money(e.amount)}</span>
              </div>
            );
            return e.user === me ? (
              <SwipeRow key={e.id} onDelete={() => removeEntry(e)}>
                {row}
              </SwipeRow>
            ) : (
              <div key={e.id}>{row}</div>
            );
          })}
        </section>
      ) : (
        <p className={`${CARD} p-5 text-center text-xs text-slate-500`}>{t("এ মাসে এই খাতায় কিছু লেখা নেই।", "Nothing written in this ledger this month.")}</p>
      )}

      <section className={`${CARD} divide-y divide-slate-100`}>
        <h3 className="flex items-center justify-between px-4 pb-2 pt-3.5 text-sm font-bold text-slate-900">
          {t("সদস্য", "Members")}
          <span className="text-xs font-semibold text-slate-400">
            {bn(people.length, lang)}/{bn(MAX_MEMBERS, lang)}
          </span>
        </h3>
        {people.map((m) => (
          <div key={m.user} className="flex min-h-12 items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
              {m.name}
              {m.user === me && <span className="text-xs font-normal text-slate-400"> ({t("আপনি", "you")})</span>}
            </span>
            {m.owner && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                <Crown className="h-3 w-3" aria-hidden="true" />
                {t("মালিক", "Owner")}
              </span>
            )}
            {((owner && m.user !== me) || (!owner && m.user === me)) && (
              <button
                type="button"
                onClick={() => takeOut(m)}
                aria-label={m.user === me ? t("খাতা ছেড়ে দিন", "Leave the ledger") : t(`${m.name}-কে সরান`, `Remove ${m.name}`)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-rose-500 hover:bg-rose-50"
              >
                {m.user === me ? <LogOut className="h-4 w-4" aria-hidden="true" /> : <UserMinus className="h-4 w-4" aria-hidden="true" />}
              </button>
            )}
          </div>
        ))}
        {owner && people.length < MAX_MEMBERS && (
          <div className="space-y-2 px-4 py-3">
            {invite ? (
              <>
                <p className="text-xs text-slate-500">{t("আমন্ত্রণ কোড (একবারই চলবে)", "Invite code (works once)")}</p>
                <div className="flex items-center gap-2">
                  <span className="font-num flex-1 rounded-xl bg-slate-100 px-3 py-2 text-center text-lg font-extrabold tracking-[0.25em] text-slate-900">{invite.code}</span>
                  <button type="button" onClick={() => shareCode(invite.code)} aria-label={t("কোড পাঠান", "Send the code")} className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  {t(`${shortDate(invite.expires.slice(0, 10), lang)} পর্যন্ত চলবে`, `Works until ${shortDate(invite.expires.slice(0, 10), lang)}`)} ·{" "}
                  <button type="button" onClick={newCode} className="font-semibold text-violet-700">
                    {t("নতুন কোড", "New code")}
                  </button>
                </p>
              </>
            ) : (
              <button type="button" onClick={newCode} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-violet-50 text-sm font-bold text-violet-700">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {t("আমন্ত্রণ কোড বানান", "Make an invite code")}
              </button>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setStarting("new")} className="min-h-11 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700">
          {t("আরেকটা খাতা খুলুন", "Make another")}
        </button>
        <button type="button" onClick={() => setStarting("join")} className="min-h-11 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700">
          {t("কোড দিয়ে যোগ দিন", "Join with a code")}
        </button>
      </div>
      {owner && (
        <button type="button" onClick={dropLedger} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-rose-600">
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("এই খাতা মুছুন", "Delete this ledger")}
        </button>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "সদস্যরা শুধু এই খাতার খরচ আর সদস্যদের নাম দেখেন: আপনার নিজের হিসাব, wallet বা ইমেইল নয়। যে যা লিখেছেন, শুধু তিনিই মুছতে পারেন।",
          "Members see only this ledger's spending and the members' names: not your own entries, wallets or email. Only whoever wrote something can delete it.",
        )}
      </p>
      {sheets}
    </div>
  );
}

/** Making a ledger, or joining one with a code. */
function StartSheet({ mode, onClose, onDone }: { mode: "new" | "join"; onClose: () => void; onDone: (message: string, id?: string) => void }) {
  const t = useT();
  const [first, setFirst] = useState("");
  const [me, setMe] = useState("");
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";
  return (
    <Sheet title={mode === "new" ? t("নতুন যৌথ খাতা", "New shared ledger") : t("কোড দিয়ে যোগ দিন", "Join with a code")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          startSave(async () => {
            const res = await onlineOnly(t, () => (mode === "new" ? createLedger(first, me) : joinLedger(first, me)));
            if (res.ok) onDone(res.message, "id" in res ? res.id : undefined);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className={box}>
          <label htmlFor="flFirst" className="text-xs text-muted">
            {mode === "new" ? t("খাতার নাম", "Ledger name") : t("আমন্ত্রণ কোড", "Invite code")}
          </label>
          <input
            {...focusOnOpen(true)}
            id="flFirst"
            value={first}
            onChange={(e) => setFirst(mode === "join" ? cleanCode(e.target.value) : e.target.value)}
            maxLength={mode === "join" ? 8 : 40}
            autoCapitalize={mode === "join" ? "characters" : undefined}
            placeholder={mode === "new" ? t("যেমন: বাসার খরচ", "e.g. Household") : "ABCD2345"}
            className={`${input} ${mode === "join" ? "tracking-[0.2em]" : ""}`}
          />
        </div>
        <div className={box}>
          <label htmlFor="flMe" className="text-xs text-muted">
            {t("খাতায় আপনার নাম", "Your name in it")}
          </label>
          <input id="flMe" value={me} onChange={(e) => setMe(e.target.value)} maxLength={40} placeholder={t("যেমন: আব্বু", "e.g. Dad")} className={input} />
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          {mode === "new"
            ? t("খোলার পর আমন্ত্রণ কোড বানিয়ে পরিবারের অন্যদের পাঠান। সর্বোচ্চ ৬ জন।", "Once made, make an invite code and send it to the others. Up to 6 people.")
            : t("যিনি খাতা খুলেছেন, তাঁর কাছ থেকে ৮ অক্ষরের কোডটা নিন।", "Get the 8-letter code from whoever made the ledger.")}
        </p>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="min-h-12 w-full rounded-full bg-brand font-bold text-white disabled:opacity-60">
          {pending ? t("একটু দাঁড়ান…", "One moment…") : mode === "new" ? t("খাতা খুলুন", "Make it") : t("যোগ দিন", "Join")}
        </button>
      </form>
    </Sheet>
  );
}

/** A household cost written in the shared ledger, and in one's own entries too if wanted. */
function AddSheet({ ledger, today, onClose, onSaved }: { ledger: Ledger; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const categories = catalog.names("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(categories.includes("বাজার") ? "বাজার" : (categories[0] ?? ""));
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today);
  const [mirror, setMirror] = useState(true);
  const [wallet, setWallet] = useState<WalletId>("cash");
  const [error, setError] = useState("");
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";

  async function save() {
    const value = parseAmountInput(amount);
    if (!(value && value > 0 && value < 1e9)) return setError(t("টাকার অঙ্ক দিন।", "Enter the amount."));
    setError("");
    const paid = Math.round(value * 100) / 100;
    const res = await runOrKeep("addLedgerEntry", [{ ledger: ledger.id, amount: paid, category, note: note.trim(), date }], t, {
      done: t("যৌথ খাতায় লেখা হলো", "Written in the shared ledger"),
      label: t(`যৌথ খাতা · ${ledger.name}`, `Shared · ${ledger.name}`),
      amount: paid,
    });
    if (!res.ok) return setError(res.message);
    if (mirror) {
      // The same cost in one's own entries, as any new expense is saved.
      const input: EntryInput = { mode: "expense", amount: paid, date, note: [ledger.name, note.trim()].filter(Boolean).join(": ").slice(0, 100), category, sub: null, wallet };
      await enqueue({ kind: "entry", input, id: crypto.randomUUID(), live: navigator.onLine });
    }
    haptic("success");
    onSaved(mirror ? t("যৌথ খাতায় আর নিজের হিসাবে লেখা হলো", "Written in the shared ledger and your own") : res.message);
  }

  return (
    <Sheet title={t(`${ledger.name}: খরচ`, `${ledger.name}: spending`)} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div className="grid grid-cols-2 gap-2.5">
          <div className={box}>
            <label htmlFor="flAmount" className="text-xs text-muted">
              {t("টাকা", "Amount")}
            </label>
            <input {...focusOnOpen(true)} id="flAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={`${input} text-lg`} />
          </div>
          <div className={box}>
            <label htmlFor="flCat" className="text-xs text-muted">
              {t("খাত", "Category")}
            </label>
            <select id="flCat" value={category} onChange={(e) => setCategory(e.target.value)} className={`${input} appearance-none`}>
              {categories.map((n) => (
                <option key={n} value={n}>
                  {nameIn(n, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2.5">
          <div className={box}>
            <label htmlFor="flNote" className="text-xs text-muted">
              {t("কী (না দিলেও চলবে)", "What for (optional)")}
            </label>
            <input id="flNote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={100} placeholder={t("যেমন: বিদ্যুৎ বিল", "e.g. electricity")} className={input} />
          </div>
          <label htmlFor="flDate" className={`${box} relative w-28`}>
            <span className="text-xs text-muted">{t("তারিখ", "Date")}</span>
            <span className="truncate font-semibold">{shortDate(date, lang)}</span>
            <input id="flDate" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
        </div>
        <label className="flex min-h-11 items-center gap-2 px-1 text-sm text-slate-700">
          <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
          {t("আমার নিজের হিসাবেও খরচ হিসেবে লিখুন", "Also write it in my own entries")}
        </label>
        {mirror && (
          <div role="radiogroup" aria-label={t("কোথা থেকে দিলেন", "Paid from")} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
            {WALLETS.map((w) => (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={wallet === w.id}
                tabIndex={wallet === w.id ? 0 : -1}
                onClick={() => setWallet(w.id)}
                className={`min-h-11 truncate rounded-xl px-1 text-xs ${wallet === w.id ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
              >
                {walletLabel(w, lang)}
              </button>
            ))}
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" className="min-h-12 w-full rounded-full bg-brand font-bold text-white">
          {t("লিখুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function FamilyClient(props: Props) {
  useRememberScreen("family", props);
  return <FamilyShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function FamilyRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="family" fallback={children} view={(props: Props) => <FamilyShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function FamilyShown(props: Props) {
  return <FamilyView {...useWaitingItems(props, applyFamily)} />;
}

