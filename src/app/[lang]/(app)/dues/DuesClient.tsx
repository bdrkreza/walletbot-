"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { AlarmClock, ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, Check, CheckCircle, ChevronDown, CircleSlash, List, MoreVertical, Pencil, Plus, RotateCcw, Send, Split, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { Modal, Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import WalletIcon from "@/components/WalletIcon";
import { useLang, useT } from "@/components/LangProvider";
import { bn, money, shortDate, taka } from "@/lib/format";
import { radioKeys } from "@/lib/radio-keys";
import { shareText } from "@/lib/share";
import { useBackClose } from "@/lib/use-back-close";
import type { T } from "@/lib/i18n";
import { dueState, type DueState } from "@/lib/dues";
import type { DebtRow } from "@/lib/queries";
import { WALLETS, walletLabel, walletMeta, type WalletId } from "@/lib/wallets";
import { deleteDebtById, offsetDues, setDebtSettled, settleDebtPart } from "../entry-actions";
import { parseAmountInput } from "@/lib/budget";
import { safeAction } from "@/lib/safe-action";
import EditDebtForm from "../entries/debt-edit/EditDebtForm";
import WaitingBadge from "@/components/WaitingBadge";
import { useWaitingDebts } from "@/components/use-pending-rows";
import { haptic } from "@/lib/haptic";
import { dequeue, keepDebtChange, readQueue, restoreQueued } from "@/lib/offline-queue";
import type { DebtSet } from "../entry-actions";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyDues } from "@/lib/waiting-apply";

type Debt = DebtRow & { settled: boolean };
type Filter = "all" | "lent" | "borrowed";

const FILTERS = (t: T): { key: Filter; label: string }[] => [
  { key: "all", label: t("সব", "All") },
  { key: "lent", label: t("পাবো", "To receive") },
  { key: "borrowed", label: t("দেবো", "To pay") },
];

function DuesView({ debts: saved, today, moreSettled = false }: { debts: Debt[]; today: string; /** There may be older settled dues than the ones loaded. */ moreSettled?: boolean }) {
  const { openEntry, toast, confirm } = useAppUI();
  const t = useT();
  const lang = useLang();
  // With the changes waiting on this phone to be sent laid over them (marked waiting).
  const { debts, waiting } = useWaitingDebts(saved);

  /**
   * Without a connection, a change to a saved due is kept on the phone and made once back online,
   * if nobody changed the due meanwhile (lib/offline-queue). False when online, or for a due
   * without the time it last changed (before that migration ran): then it goes to the server.
   */
  const keptOffline = (d: Debt, set: DebtSet | null, said: string) => {
    // A due made on this phone that the server doesn't have yet (still waiting, or a moment from
    // saved): deleted, it is simply taken off the phone; changed, the change waits behind it in the
    // same list (so it is made once the due is saved), online too.
    const made = waitingNew(d);
    if (made && !set) {
      dequeue(made.id);
      haptic("delete");
      toast(t("হিসাব মুছে ফেলা হয়েছে", "Deleted"), { label: t("ফেরান", "Undo"), run: () => restoreQueued(made) });
      return true;
    }
    if (!made && (navigator.onLine || !d.updated_at)) return false;
    const online = navigator.onLine;
    void keepDebtChange({ id: d.id, set, person: d.person, amount: d.amount, direction: d.direction }, made ? "fresh" : d.updated_at!, !!made && online);
    haptic(set ? "success" : "delete");
    toast(made && online ? (set?.settled ? t("পরিশোধ হয়েছে", "Settled") : t("হিসাব আপডেট হয়েছে", "Due updated")) : said);
    return true;
  };
  const [filter, setFilter] = useState<Filter>("all");
  /** The new due waiting on this phone to be saved, behind this row; null for one the server has. */
  const waitingNew = (d: Debt) => readQueue().find((x) => x.kind === "entry" && x.id === d.id && x.input.mode === "due") ?? null;
  const [busy, start] = useTransition();
  /** The due being settled, while its wallet is chosen. */
  const [settling, setSettling] = useState<Debt | null>(null);

  const open = debts.filter((d) => !d.settled);
  const lent = open.filter((d) => d.direction === "lent");
  const borrowed = open.filter((d) => d.direction === "borrowed");
  const sum = (l: Debt[]) => l.reduce((s, d) => s + d.amount, 0);
  const people = (l: Debt[]) => new Set(l.map((d) => d.person)).size;

  /** Opens the phone's share sheet with a message; where there is none, the words are copied. */
  const send = async (text: string) => {
    const result = await shareText(text, "My Wallet");
    if (result === "copied") toast(t("লেখাটা কপি হয়েছে, যেখানে খুশি পেস্ট করুন", "Copied: paste it anywhere"));
    else if (result === "failed") toast(t("পাঠানো গেল না", "Could not share it"));
  };
  /** A polite nudge to the one who owes: what for, how much, and since when. */
  const remindText = (d: Debt) =>
    t(
      `${d.person}, ${shortDate(d.occurred_on, "bn")} তারিখের ${d.note ? `"${d.note}" বাবদ ` : ""}${money(d.amount)} এখনো বাকি আছে।${d.due_on ? ` ফেরতের তারিখ ${shortDate(d.due_on, "bn")}।` : ""} সময় করে দিয়ে দিলে ভালো হয়। ধন্যবাদ।`,
      `Hi ${d.person}, a reminder that ${money(d.amount)}${d.note ? ` for "${d.note}"` : ""} from ${shortDate(d.occurred_on, "en")} is still due.${d.due_on ? ` It was to come back by ${shortDate(d.due_on, "en")}.` : ""} Thank you.`,
    );
  /**
   * One person's account as a note to send them: what each of us is to get, a line a due with its
   * day and what it was for, each side's total, one taken from the other, where that leaves us,
   * and what was settled lately and when (part payments and set-offs too), so it reads at a glance.
   * Written from the user's side ("আমি পাবো") to the person ("আপনি পাবেন").
   */
  const statementText = (name: string, dues: Debt[]) => {
    const amt = (n: number) => taka(Math.round(n * 100) / 100, lang);
    const year = (date: string) => bn(Number(date.slice(0, 4)), lang).replace(/[,،]/g, "");
    const open = dues.filter((d) => !d.settled).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
    const mine = open.filter((d) => d.direction === "lent");
    const theirs = open.filter((d) => d.direction === "borrowed");
    const line = (d: Debt) => `• ${shortDate(d.occurred_on, lang)}${d.note ? ` · ${d.note}` : ""} — ${amt(d.amount)}`;
    const part = (title: string, list: Debt[]) =>
      list.length ? [title, ...list.map(line), t(`মোট: ${amt(sum(list))}`, `Total: ${amt(sum(list))}`), ""] : [];
    const get = sum(mine);
    const give = sum(theirs);
    const net = Math.round((get - give) * 100) / 100;
    const out: string[] = [
      t(`${name}, আমাদের হিসাব`, `${name}, our account`),
      t(`(${shortDate(today, lang)} ${year(today)} পর্যন্ত)`, `(as of ${shortDate(today, lang)} ${year(today)})`),
      "",
      ...part(t("📥 আমি পাবো", "📥 You owe me"), mine),
      ...part(t("📤 আপনি পাবেন", "📤 I owe you"), theirs),
    ];
    if (mine.length && theirs.length) {
      const [big, small] = get >= give ? [get, give] : [give, get];
      out.push(`🧮 ${amt(big)} − ${amt(small)} = ${amt(big - small)}`);
    }
    if (open.length) {
      out.push(
        net === 0
          ? t("👉 সব মিলিয়ে: শোধবোধ", "👉 In all: we're even")
          : net > 0
            ? t(`👉 সব মিলিয়ে আমি পাবো ${amt(net)}`, `👉 In all you owe me ${amt(net)}`)
            : t(`👉 সব মিলিয়ে আমি দেবো ${amt(-net)}`, `👉 In all I owe you ${amt(-net)}`),
      );
    } else {
      out.push(t("👉 খোলা কোনো হিসাব নেই: শোধবোধ", "👉 Nothing is open: we're even"));
    }
    // What was settled lately, newest first: the day it was, the due it was, and how.
    const settled = dues
      .filter((d) => d.settled)
      .sort((a, b) => (b.settled_on ?? b.occurred_on).localeCompare(a.settled_on ?? a.occurred_on))
      .slice(0, 8);
    if (settled.length) {
      // A piece of a due paid back in parts: others of this person's dues share its part_of.
      const piece = (d: Debt) => !!d.part_of && dues.filter((x) => x.part_of === d.part_of).length > 1;
      out.push(
        "",
        t("✅ যা মিটেছে", "✅ Settled"),
        ...settled.map((d) => {
          const when = d.settled_on ? `${shortDate(d.settled_on, lang)}: ` : "";
          const what = `${shortDate(d.occurred_on, lang)}${d.note ? ` · ${d.note}` : ""}`;
          const how = d.direction === "lent" ? t("ফেরত পেয়েছি", "you paid me back") : t("শোধ করেছি", "I paid you back");
          return `• ${when}${amt(d.amount)} ${how}${piece(d) ? t(" (আংশিক)", " (in part)") : ""} — ${what}`;
        }),
      );
    }
    return out.join("\n");
  };

  /** With someone who owes me and whom I owe too: where the two leave us. */
  const netText = (lent: number, borrowed: number) => {
    const net = Math.round((lent - borrowed) * 100) / 100;
    return net === 0
      ? t("সব মিলিয়ে: শোধবোধ", "In all: even")
      : net > 0
        ? t(`সব মিলিয়ে পাবেন ${money(net)}`, `In all they owe you ${money(net)}`)
        : t(`সব মিলিয়ে দেবেন ${money(-net)}`, `In all you owe ${money(-net)}`);
  };
  /** Setting the two sides against each other (offsetDues), asked first: it settles dues on both. */
  function askOffset(name: string, lent: number, borrowed: number) {
    const both = Math.min(lent, borrowed);
    confirm({
      title: t("কাটাকাটি করবেন?", "Set these off?"),
      message: t(
        `${name} আপনাকে দেবে ${money(lent)}, আপনি দেবেন ${money(borrowed)}। দুদিক থেকে ${money(both)} মিটে যাবে, পুরনোগুলো আগে; কোনো ওয়ালেটে টাকা ঢুকবে বা বেরোবে না। ${netText(lent, borrowed)}।`,
        `${name} owes you ${money(lent)} and you owe ${money(borrowed)}. ${money(both)} is settled on both sides, oldest first; no wallet moves. ${netText(lent, borrowed)}.`,
      ),
      confirmLabel: t("হ্যাঁ, কাটাকাটি করুন", "Yes, set off"),
      onConfirm: async () => {
        // It cuts dues on the server (a part settled, the rest a new due): only with a connection.
        if (!navigator.onLine) return toast(t("কাটাকাটি করতে নেট লাগবে", "Setting off needs a connection"));
        const res = await safeAction(() => offsetDues(name), t);
        haptic(res.ok ? "success" : "error");
        toast(res.message);
      },
    });
  }

  const list = useMemo(() => debts.filter((d) => filter === "all" || d.direction === filter), [debts, filter]);
  /** One card a due, or one row a person with their dues under it. */
  const [view, setView] = useState<"list" | "people">("list");
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  /** The step whose menu (edit, delete) is open, in the people view. */
  const [menuFor, setMenuFor] = useState<string | null>(null);
  useBackClose(() => setMenuFor(null), menuFor !== null);
  /** The due pressed and held (or its three dots tapped in the list): its sheet is open. */
  const [heldId, setHeldId] = useState<string | null>(null);
  const held = heldId ? debts.find((d) => d.id === heldId) : undefined;
  /** The due being changed, in a sheet over the list (so the place in the list is kept). */
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId ? debts.find((d) => d.id === editingId) : undefined;

  // A due paid back in parts is several rows that share `part_of`: what the bill was in all, and
  // how much of it is settled. Settled dues are loaded only so far back, so an old bill may count short.
  const bills = useMemo(() => {
    const all = new Map<string, { total: number; paid: number; pieces: number }>();
    for (const d of debts) {
      if (!d.part_of) continue;
      const b = all.get(d.part_of) ?? { total: 0, paid: 0, pieces: 0 };
      b.total += d.amount;
      if (d.settled) b.paid += d.amount;
      b.pieces += 1;
      all.set(d.part_of, b);
    }
    return all;
  }, [debts]);
  /** The bill this due is a piece of, and what was paid of it besides this piece; null when it is whole. */
  const billOf = (d: Debt) => {
    const b = d.part_of ? bills.get(d.part_of) : undefined;
    return b && b.pieces > 1 ? { total: b.total, before: b.paid - (d.settled ? d.amount : 0) } : null;
  };

  /**
   * `paid` less than the due's amount: only that much came back (or was paid), and the rest stays
   * open as a due of its own, to be paid back on `restDueOn` when one was given.
   */
  function settle(d: Debt, settled: boolean, wallet: WalletId | null = null, paid: number | null = null, restDueOn: string | null = null) {
    const part = settled && paid !== null && Math.round(paid * 100) < Math.round(d.amount * 100);
    // Cutting a due in two makes a new one on the server: only with a connection.
    if (part && !navigator.onLine) return toast(t("আংশিক পরিশোধ করতে নেট লাগবে", "Paying part of a due needs a connection"));
    if (part && waitingNew(d)) return toast(t("হিসাবটা সেভ হচ্ছে, এক মুহূর্ত পরে আবার চেষ্টা করুন", "This due is still saving: try again in a moment"));
    if (keptOffline(d, settled ? { settled: true, settled_wallet: wallet } : { settled: false }, settled ? t("নেট এলে পরিশোধ হবে", "Settles when you're back online") : t("নেট এলে আবার চালু হবে", "Reopens when you're back online"))) {
      setSettling(null);
      return;
    }
    start(async () => {
      const res = await safeAction(() => (part ? settleDebtPart(d.id, paid!, wallet, restDueOn) : setDebtSettled(d.id, settled, wallet)), t);
      setSettling(null);
      if (!res.ok || !settled) return toast(res.message);
      const where = wallet && res.moved ? walletLabel(walletMeta(wallet), lang) : null;
      if (part) {
        const rest = money((Math.round(d.amount * 100) - Math.round(paid! * 100)) / 100);
        const said =
          d.direction === "lent"
            ? t(`${d.person} ${money(paid!)} দিয়েছেন${where ? ` (${where})` : ""}, বাকি ${rest}`, `${d.person} paid ${money(paid!)}${where ? ` (${where})` : ""}; ${rest} left`)
            : t(`${d.person}-কে ${money(paid!)} দেওয়া হয়েছে${where ? ` (${where})` : ""}, বাকি ${rest}`, `Paid ${d.person} ${money(paid!)}${where ? ` (${where})` : ""}; ${rest} left`);
        return toast(res.warning ? `${said} · ⚠ ${res.warning}` : said);
      }
      const said =
        where
          ? d.direction === "lent"
            ? t(`${d.person}-এর টাকা ${where}-এ যোগ হয়েছে`, `${d.person}'s money added to ${where}`)
            : t(`${where} থেকে ${d.person}-কে দেওয়া হয়েছে`, `Paid ${d.person} from ${where}`)
          : t(`${d.person}-এর হিসাব পরিশোধিত হয়েছে`, `${d.person}'s due is settled`);
      toast(res.warning ? `${said} · ⚠ ${res.warning}` : said);
    });
  }

  /** Reopening takes back the wallet move of the settlement, so it is asked first. */
  function reopen(d: Debt) {
    const where = d.settled_wallet ? walletLabel(walletMeta(d.settled_wallet), lang) : null;
    confirm({
      kind: "reopen",
      title: t("আবার চালু করবেন?", "Reopen this due?"),
      message: where
        ? d.direction === "lent"
          ? t(`${d.person}-এর হিসাব আবার বাকি হবে, আর ${where} থেকে ${money(d.amount)} বাদ যাবে।`, `${d.person}'s due opens again, and ${money(d.amount)} comes off ${where}.`)
          : t(`${d.person}-এর হিসাব আবার বাকি হবে, আর ${where}-এ ${money(d.amount)} ফিরবে।`, `${d.person}'s due opens again, and ${money(d.amount)} goes back to ${where}.`)
        : t(`${d.person}-এর হিসাব আবার বাকি হিসেবে দেখাবে।`, `${d.person}'s due will show as open again.`),
      confirmLabel: t("হ্যাঁ, চালু করুন", "Yes, reopen"),
      onConfirm: async () => {
        if (keptOffline(d, { settled: false }, t("নেট এলে আবার চালু হবে", "Reopens when you're back online"))) return;
        const res = await setDebtSettled(d.id, false);
        toast(res.message);
      },
    });
  }

  function remove(d: Debt) {
    // Deleting takes back every wallet move the due made: warn, and point to settling instead.
    const touched = !!d.wallet || (d.settled && !!d.settled_wallet);
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: touched
        ? t(
            `${d.person}-এর ${money(d.amount)} হিসাবটি মুছে যাবে, আর এর জন্য ওয়ালেটে যা যোগ-বিয়োগ হয়েছিল তা-ও উল্টে যাবে। টাকা ফেরত না পেলে মুছবেন না: "পরিশোধিত"-তে "ওয়ালেটে নয়" বেছে নিন।`,
            `${d.person}'s ${money(d.amount)} due will be deleted, and the wallet changes it made are undone too. If the money won't come back, don't delete it: settle it with "No wallet".`,
          )
        : t(`${d.person}-এর ${money(d.amount)} হিসাবটি মুছে যাবে।`, `${d.person}'s ${money(d.amount)} due will be deleted.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => {
        if (keptOffline(d, null, t("নেট এলে মুছে যাবে", "Deleted when you're back online"))) return;
        const res = await deleteDebtById(d.id);
        toast(res.message);
      },
    });
  }

  // The same dues, one row a person: what is still open with them each way, and their dues under
  // it. A person is a name as written, small letters and spaces aside ("Rahim" and "rahim " are
  // one; "Rahim" and "Rahim bhai" are two). Those with the most still open come first.
  const byPerson = useMemo(() => {
    const groups = new Map<string, { key: string; name: string; dues: Debt[]; lent: number; borrowed: number }>();
    for (const d of list) {
      const key = d.person.trim().replace(/\s+/g, " ").toLowerCase();
      const g = groups.get(key) ?? { key, name: d.person.trim(), dues: [], lent: 0, borrowed: 0 };
      g.dues.push(d);
      if (!d.settled) g[d.direction] += d.amount;
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.lent + b.borrowed - (a.lent + a.borrowed) || a.name.localeCompare(b.name));
  }, [list]);

  // The people in two parts, as one asks about them: who owes me, and whom I owe, each with what is
  // still open that way and its total. Someone with both is in both, under each with that side's
  // dues. Dues already settled stay with their person: under the other side when nothing of their
  // own side is open, and those with nothing open at all come last, in a part of their own.
  const peopleSections = useMemo(() => {
    const side = (dir: "lent" | "borrowed") => {
      const other = dir === "lent" ? "borrowed" : "lent";
      return byPerson
        .filter((g) => g[dir] > 0)
        .sort((a, b) => b[dir] - a[dir])
        .map((g) => ({ key: g.key, name: g.name, amount: g[dir], lent: g.lent, borrowed: g.borrowed, dues: g.dues.filter((d) => d.direction === dir || g[other] === 0) }));
    };
    const total = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);
    const toGet = side("lent");
    const toPay = side("borrowed");
    const done = byPerson.filter((g) => !g.lent && !g.borrowed).map((g) => ({ key: g.key, name: g.name, amount: 0, lent: 0, borrowed: 0, dues: g.dues }));
    return [
      { key: "lent", label: t("যাদের কাছে পাবো", "They owe me"), tone: "text-emerald-700", avatar: "bg-emerald-50 text-emerald-700", rows: toGet, total: total(toGet) },
      { key: "borrowed", label: t("যাদের দেবো", "I owe them"), tone: "text-rose-700", avatar: "bg-rose-50 text-rose-700", rows: toPay, total: total(toPay) },
      { key: "settled", label: t("সব পরিশোধিত", "All settled"), tone: "text-slate-500", avatar: "bg-slate-100 text-slate-500", rows: done, total: 0 },
    ].filter((s) => s.rows.length > 0);
  }, [byPerson, t]);

  /** One due's card, in the list. Under a person the dues are steps (`dueSteps`). */
  const dueCard = (d: Debt) => {
    const isLent = d.direction === "lent";
    const tone = isLent ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700";
    return (
      // Pushed right to edit, left to delete (still asked first), as the links in it do.
      <SwipeRow
        key={d.id}
        onEdit={() => setEditingId(d.id)}
        onDelete={() => remove(d)}
        onLongPress={() => setHeldId(d.id)}
        outerClassName="card-shadow rounded-2xl"
        className={`flex items-center justify-between gap-2 rounded-2xl border bg-white py-2 pl-3 pr-1 ${
          d.settled ? "border-slate-100 opacity-65" : "border-slate-900/6"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${tone}`} aria-hidden="true">
            {[...d.person][0]}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={`truncate text-xs font-bold text-slate-900 ${d.settled ? "line-through" : ""}`}>{d.person}</span>
              <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${tone}`}>{isLent ? t("পাবো", "To receive") : t("দেবো", "To pay")}</span>
              {waiting.has(d.id) && <WaitingBadge />}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {d.note || t("ধার/বাকি", "Due")} • <span className="font-num">{shortDate(d.occurred_on, lang)}</span>
              {(d.settled ? d.settled_wallet : d.wallet) && ` • ${walletLabel(walletMeta(d.settled ? d.settled_wallet : d.wallet), lang)}`}
            </p>
            {d.due_on && !d.settled && (
              <DueBadge state={dueState(d, today)} date={shortDate(d.due_on, lang)} lent={isLent} />
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
        <div className="flex flex-col items-end gap-1.5">
          <span className={`font-num text-xs font-extrabold ${isLent ? "text-emerald-600" : "text-rose-600"}`}>{money(d.amount)}</span>
          {/* An open due is settled from its sheet (the dots, or press and hold): the card only says what is owed. */}
          {d.settled && (
            <button
              type="button"
              disabled={busy}
              onClick={() => reopen(d)}
              title={t("আবার চালু করুন", "Reopen")}
              aria-label={t(`${d.person}: পরিশোধিত, আবার চালু করুন`, `${d.person}: settled, reopen`)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 hover:text-slate-800 disabled:opacity-60"
            >
              <Check className="h-3 w-3" />
              {t("পরিশোধিত", "Settled")}
              <RotateCcw className="ml-0.5 h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
          {/* Edit, delete and the due's details are in the sheet these open (press and hold does too). */}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t(`${d.person}: বিবরণ, এডিট বা মুছুন`, `${d.person}: details, edit or delete`)}
            onClick={() => setHeldId(d.id)}
            // As tall as a finger needs, without making the card taller for it.
            className="-my-2 flex h-11 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </div>
      </SwipeRow>
    );
  };

  // Under a person the same dues are a line of steps, not cards: the name and the face are on the
  // row above already. What is still open comes first, with a button that says what happened
  // ("পেয়েছি", "দিয়েছি"); what is settled follows as "৳১০০ ফেরত পেয়েছি", with the way to take it back.
  // The line between the dots is drawn by each step for its own height, so it never breaks.
  // Edit and delete are behind the three dots; press and hold opens the due's sheet, as in the list.
  const dueSteps = (dues: Debt[]) => {
    const steps = [...dues].sort((a, b) => Number(a.settled) - Number(b.settled));
    return steps.map((d, i) => {
      const isLent = d.direction === "lent";
      const state = d.settled ? null : dueState(d, today);
      const where = d.settled ? d.settled_wallet : d.wallet;
      const what = d.note || t("ধার/বাকি", "Due");
      const bill = billOf(d);
      const edit = () => setEditingId(d.id);
      return (
        <div key={d.id} className="relative">
        <SwipeRow onEdit={edit} onDelete={() => remove(d)} onLongPress={() => setHeldId(d.id)} className="flex gap-3 bg-slate-50 pl-3.5 pr-1.5">
          <div className="flex w-6 shrink-0 flex-col items-center" aria-hidden="true">
            <span className={`w-0.5 flex-none basis-2.5 ${i === 0 ? "" : "bg-slate-200"}`} />
            <span
              className={`flex h-6 w-6 flex-none items-center justify-center rounded-full ${
                d.settled ? "bg-emerald-100 text-emerald-700" : state === "overdue" ? "bg-rose-100" : "bg-amber-100"
              }`}
            >
              {d.settled ? <Check className="h-3.5 w-3.5" /> : <span className={`h-2 w-2 rounded-full ${state === "overdue" ? "bg-rose-600" : "bg-amber-600"}`} />}
            </span>
            <span className={`w-0.5 flex-1 ${i === steps.length - 1 ? "" : "bg-slate-200"}`} />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5">
            <div className="min-w-0 flex-1">
              <p className={`truncate text-xs font-bold ${d.settled ? "text-slate-500" : "text-slate-900"}`}>
                {d.settled
                  ? isLent
                    ? t(`${money(d.amount)} ফেরত পেয়েছি`, `Got ${money(d.amount)} back`)
                    : t(`${money(d.amount)} দিয়েছি`, `Paid ${money(d.amount)}`)
                  : what}
              </p>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                {waiting.has(d.id) && <WaitingBadge />}
                <span className="truncate">
                {d.settled && `${what} • `}
                <span className="font-num">{shortDate(d.occurred_on, lang)}</span>
                {where && ` • ${walletLabel(walletMeta(where), lang)}`}
                {bill && !d.settled && ` • ${t(`${money(bill.total)} এর বাকি অংশ`, `rest of ${money(bill.total)}`)}`}
                </span>
              </p>
              {d.due_on && !d.settled && <DueBadge state={state} date={shortDate(d.due_on, lang)} lent={isLent} />}
            </div>
            {d.settled ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => reopen(d)}
                title={t("আবার চালু করুন", "Reopen")}
                aria-label={t(`${what}: পরিশোধিত, আবার চালু করুন`, `${what}: settled, reopen`)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                <span className={`font-num shrink-0 text-xs font-extrabold ${isLent ? "text-emerald-600" : "text-rose-600"}`}>{money(d.amount)}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSettling(d)}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isLent ? t("পেয়েছি", "Got it") : t("দিয়েছি", "Paid")}
                </button>
              </>
            )}
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuFor === d.id}
              aria-label={t(`${what}: এডিট বা মুছুন`, `${what}: edit or delete`)}
              onClick={() => setMenuFor(menuFor === d.id ? null : d.id)}
              className="-ml-1.5 flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </div>
        </SwipeRow>
        {menuFor === d.id && (
          <>
            <button type="button" tabIndex={-1} aria-label={t("বন্ধ করুন", "Close")} onClick={() => setMenuFor(null)} className="fixed inset-0 z-20 cursor-default" />
            {/* Beside the dots and inside the card, which cuts off what leaves it: the last step's opens upwards. */}
            <div
              role="menu"
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.preventDefault();
                setMenuFor(null);
              }}
              className={`absolute right-11 z-30 w-36 animate-pop overflow-hidden rounded-2xl border border-slate-100 bg-white py-1 shadow-xl ${i === steps.length - 1 ? "bottom-1" : "top-1"}`}
            >
              <button
                type="button"
                role="menuitem"
                autoFocus
                onClick={() => {
                  setMenuFor(null);
                  edit();
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4 text-slate-500" />
                {t("এডিট", "Edit")}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuFor(null);
                  remove(d);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
                {t("মুছুন", "Delete")}
              </button>
            </div>
          </>
        )}
        </div>
      );
    });
  };

  return (
    <div className="space-y-4 px-4 pb-6 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("বাকি ও পাওনার হিসাব", "Dues")}</h2>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Link
            href="/split"
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:text-emerald-700 hover:ring-emerald-300"
          >
            <Split className="h-3.5 w-3.5" />
            {t("বিল ভাগ", "Split bill")}
          </Link>
          <button
            type="button"
            onClick={() => openEntry("due")}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("নতুন বাকি", "New due")}
          </button>
        </div>
      </div>

      {/* The two totals in one card: what is to come and what is owed, each with how many
          people. Pressing one shows only those dues below; pressing it again shows all. */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-2 ring-1 ring-slate-200">
        {(
          [
            { key: "lent", label: t("পাবো", "To receive"), of: lent, Icon: ArrowDownLeft, badge: "bg-emerald-50 text-emerald-700", amount: "text-emerald-800" },
            { key: "borrowed", label: t("দেবো", "To pay"), of: borrowed, Icon: ArrowUpRight, badge: "bg-rose-50 text-rose-700", amount: "text-rose-800" },
          ] as const
        ).map(({ key, label, of, Icon, badge, amount }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(filter === key ? "all" : key)}
            className={`flex min-h-12 min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left ${filter === key ? "bg-slate-100" : ""}`}
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${badge}`}>
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs text-slate-600">
                {label} · {t(`${bn(people(of), lang)} জন`, `${people(of)} ${people(of) === 1 ? "person" : "people"}`)}
              </span>
              <span className={`font-num block truncate text-lg font-extrabold leading-tight ${amount}`}>{money(sum(of))}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-600">{view === "people" ? t("মানুষ অনুযায়ী", "By person") : t("সব হিসাব", "All entries")}</p>
        <div className="flex gap-1 rounded-xl bg-slate-200/70 p-1" role="group" aria-label={t("দেখার ধরন", "View")}>
          {(
            [
              { key: "list", label: t("তালিকা", "List"), Icon: List },
              { key: "people", label: t("মানুষ", "People"), Icon: Users },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${view === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-1.5 rounded-xl bg-slate-200/70 p-1" role="group" aria-label={t("ফিল্টার", "Filter")}>
        {FILTERS(t).map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${filter === f.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {list.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-center text-xs text-slate-400">
            {t("কোনো বাকি বা পাওনার তথ্য নেই।", "No dues yet.")}
          </div>
        ) : (
          view === "people" ? (
            peopleSections.map((s) => (
              <section key={s.key} aria-label={s.label} className="space-y-1.5">
                <div className={`flex items-baseline justify-between gap-2 px-1 pt-1 text-[13px] font-bold ${s.tone}`}>
                  <h2>{s.label}</h2>
                  {s.total > 0 && <span className="font-num font-extrabold">{money(s.total)}</span>}
                </div>
                <div className="card-shadow divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-900/6 bg-white">
                  {s.rows.map((r) => {
                    const id = `${s.key}:${r.key}`;
                    const isOpen = id === openPerson;
                    const openCount = r.dues.filter((d) => !d.settled).length;
                    return (
                      <div key={r.key}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenPerson(isOpen ? null : id)}
                          className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2.5 text-left"
                        >
                          <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.avatar}`}>
                            {[...r.name][0]}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-slate-900">{r.name}</span>
                            <span className="block truncate text-[11px] text-slate-500">
                              {r.lent > 0 && r.borrowed > 0
                                ? netText(r.lent, r.borrowed)
                                : openCount
                                  ? t(`${bn(openCount, lang)}টি বাকি`, `${openCount} open`)
                                  : t(`${bn(r.dues.length, lang)}টি পরিশোধিত`, `${r.dues.length} settled`)}
                            </span>
                          </span>
                          {r.amount > 0 && <span className={`font-num shrink-0 text-sm font-extrabold ${s.tone}`}>{money(r.amount)}</span>}
                          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-100 bg-slate-50 py-1.5">
                            {dueSteps(r.dues)}
                            {r.lent > 0 && r.borrowed > 0 && (
                              <div className="px-3.5 pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => askOffset(r.name, r.lent, r.borrowed)}
                                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-bold text-white disabled:opacity-60"
                                >
                                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                                  {t(`কাটাকাটি করুন: ${money(Math.min(r.lent, r.borrowed))}`, `Set off ${money(Math.min(r.lent, r.borrowed))}`)}
                                </button>
                              </div>
                            )}
                            {openCount > 0 && (
                              <div className="px-3.5 pb-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => send(statementText(r.name, debts.filter((d) => d.person.trim().replace(/\s+/g, " ").toLowerCase() === r.key)))}
                                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-xs font-bold text-slate-700 ring-1 ring-slate-200"
                                >
                                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                  {t("হিসাবটা পাঠান", "Send this account")}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            list.map(dueCard)
          )
        )}
        {/* Only the latest settled dues are loaded; the older ones come on asking. */}
        {moreSettled && (
          <Link href="/dues?old=1" replace scroll={false} className="flex min-h-11 items-center justify-center rounded-2xl text-xs font-bold text-slate-600">
            {t("পুরনো পরিশোধিত ধারও দেখুন", "Show older settled dues too")}
          </Link>
        )}
      </div>

      {held && (
        <DueSheet
          debt={held}
          today={today}
          bill={billOf(held)}
          busy={busy}
          onClose={() => setHeldId(null)}
          onSettle={() => {
            setHeldId(null);
            setSettling(held);
          }}
          onReopen={() => {
            setHeldId(null);
            reopen(held);
          }}
          onRemind={() => send(remindText(held))}
          onEdit={() => {
            setHeldId(null);
            setEditingId(held.id);
          }}
          onDelete={() => {
            setHeldId(null);
            remove(held);
          }}
        />
      )}

      {editing && (
        <Sheet title={t("ধার এডিট", "Edit due")} onClose={() => setEditingId(null)}>
          <EditDebtForm
            key={editing.id}
            debt={{
              id: editing.id,
              direction: editing.direction,
              person: editing.person,
              amount: editing.amount,
              note: editing.note ?? "",
              date: editing.occurred_on,
              dueOn: editing.due_on ?? "",
              wallet: editing.wallet ?? "",
            }}
            onCancel={() => setEditingId(null)}
            keepAlways={!!waitingNew(editing)}
            onOffline={(set) => {
              if (!keptOffline(editing, set, t("নেট এলে সেভ হবে", "Saves when you're back online"))) return false;
              setEditingId(null);
              return true;
            }}
            onDone={() => {
              setEditingId(null);
              toast(t("সেভ হয়েছে", "Saved"));
            }}
          />
        </Sheet>
      )}

      {settling && (
        <SettleDialog debt={settling} busy={busy} onClose={() => !busy && setSettling(null)} onSettle={(w, paid, restDueOn) => settle(settling, true, w, paid, restDueOn)} today={today} />
      )}
    </div>
  );
}

/** Marks a due settled, asking which wallet the money came back into or was paid from. */
function SettleDialog({
  debt,
  busy,
  today,
  onClose,
  onSettle,
}: {
  debt: Debt;
  busy: boolean;
  today: string;
  onClose: () => void;
  /** The wallet, how much of the due this settles, and for a part, when the rest is to come. */
  onSettle: (wallet: WalletId | null, paid: number, restDueOn: string | null) => void;
}) {
  const t = useT();
  const lang = useLang();
  const lent = debt.direction === "lent";
  // All of it unless less is written: 100 of 150 today leaves 50 open as a due of its own.
  const [amount, setAmount] = useState(String(debt.amount));
  const [restDueOn, setRestDueOn] = useState(debt.due_on && debt.due_on >= today ? debt.due_on : "");
  const paid = parseAmountInput(amount);
  const cents = (n: number) => Math.round(n * 100);
  const valid = paid !== null && Number.isFinite(paid) && paid >= 0.005 && cents(paid) <= cents(debt.amount);
  const rest = valid ? (cents(debt.amount) - cents(paid)) / 100 : 0;
  // A due that never touched a wallet (one saved before wallets, or with "No wallet") settles
  // without one too, unless the user picks one.
  const [wallet, setWallet] = useState<WalletId | "none">(debt.wallet ?? "none");
  const tile = (active: boolean) =>
    `flex items-center gap-2 rounded-xl px-2.5 py-2 text-left ring-1 transition ${
      active ? "bg-emerald-50 text-emerald-800 ring-emerald-500" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
    }`;
  return (
    <Modal label={t("পরিশোধিত", "Settle")} narrow onClose={onClose}>
      <h3 className="text-base font-bold text-slate-900">
        {lent ? t(`${debt.person} টাকা ফেরত দিয়েছেন?`, `Did ${debt.person} pay you back?`) : t(`${debt.person}-কে টাকা ফেরত দিয়েছেন?`, `Did you pay ${debt.person} back?`)}
      </h3>
      <p className="mt-1 text-xs text-slate-500">
        <span className="font-num font-bold text-slate-700">{money(debt.amount)}</span>{" "}
        {lent ? t("কোন ওয়ালেটে এলো?", "came into which wallet?") : t("কোন ওয়ালেট থেকে গেল?", "left which wallet?")}
      </p>
      <div className="mt-3.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("ওয়ালেট", "Wallet")} onKeyDown={(e) => radioKeys(e)}>
        {WALLETS.map((w) => (
          <button
            key={w.id}
            type="button"
            role="radio"
            aria-checked={wallet === w.id}
            tabIndex={wallet === w.id ? 0 : -1}
            onClick={() => setWallet(w.id)}
            className={tile(wallet === w.id)}
          >
            <WalletIcon id={w.id} size="sm" />
            <span className="truncate text-xs font-bold">{walletLabel(w, lang)}</span>
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={wallet === "none"}
          tabIndex={wallet === "none" ? 0 : -1}
          onClick={() => setWallet("none")}
          className={`col-span-2 justify-center ${tile(wallet === "none")}`}
        >
          <CircleSlash className="h-4 w-4" aria-hidden="true" />
          <span className="text-xs font-bold">{t("ওয়ালেটে নয়", "No wallet")}</span>
        </button>
      </div>
      <div className="mt-3.5">
        <label htmlFor="settle-amount" className="mb-1 block text-xs font-bold text-slate-700">
          {lent ? t("কত টাকা পেয়েছেন?", "How much did you get?") : t("কত টাকা দিয়েছেন?", "How much did you pay?")}
        </label>
        <div className={`flex h-11 items-center rounded-xl bg-white px-3 ring-1 ${valid ? "ring-slate-200 focus-within:ring-emerald-500" : "ring-rose-400"}`}>
          <span className="text-sm text-slate-400">৳</span>
          <input
            id="settle-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!valid}
            aria-describedby="settle-amount-note"
            className="font-num ml-1.5 w-full bg-transparent text-base font-bold text-slate-900 outline-none"
          />
        </div>
        <p id="settle-amount-note" aria-live="polite" className={`mt-1 text-[11px] ${valid ? "text-slate-500" : "font-semibold text-rose-600"}`}>
          {!valid
            ? t(`${money(debt.amount)} বা তার কম একটা অঙ্ক লিখুন`, `Enter an amount up to ${money(debt.amount)}`)
            : rest > 0
              ? t(`বাকি ${money(rest)} আলাদা হিসাব হয়ে খোলা থাকবে`, `${money(rest)} stays open as a due of its own`)
              : t("পুরো টাকা। কম পেলে অঙ্কটা কমিয়ে লিখুন, বাকিটা খোলা থাকবে।", "The whole amount. Got less? Write less, and the rest stays open.")}
        </p>
      </div>
      {valid && rest > 0 && (
        <div className="mt-2.5">
          <label htmlFor="settle-rest-date" className="mb-1 block text-xs font-bold text-slate-700">
            {lent ? t("বাকিটা কবে পাবেন? (না দিলেও চলে)", "When is the rest due back? (optional)") : t("বাকিটা কবে দেবেন? (না দিলেও চলে)", "When will you pay the rest? (optional)")}
          </label>
          <input
            id="settle-rest-date"
            type="date"
            min={today}
            value={restDueOn}
            onChange={(e) => setRestDueOn(e.target.value)}
            className="h-11 w-full rounded-xl bg-white px-3 text-sm font-semibold text-slate-900 ring-1 ring-slate-200 outline-none focus:ring-emerald-500"
          />
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={onClose} disabled={busy} className="rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600">
          {t("বাতিল", "Cancel")}
        </button>
        <button
          type="button"
          onClick={() => valid && onSettle(wallet === "none" ? null : wallet, paid, rest > 0 && restDueOn ? restDueOn : null)}
          disabled={busy || !valid}
          className="rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy ? t("সেভ হচ্ছে…", "Saving…") : rest > 0 ? t("আংশিক পরিশোধ", "Part paid") : t("পরিশোধিত", "Settled")}
        </button>
      </div>
    </Modal>
  );
}

/** The pay-back date, coloured by how close it is. */
/**
 * One due, opened from the bottom by a press and hold: what it is first (when, which wallet, when
 * it is to come back, and what came back already if it was paid in parts), then the one thing
 * most often done with it, with edit and delete beside that.
 */
function DueSheet({
  debt,
  today,
  bill,
  busy,
  onClose,
  onSettle,
  onReopen,
  onRemind,
  onEdit,
  onDelete,
}: {
  debt: Debt;
  today: string;
  /** The bill this due is a piece of, and what was paid of it besides this piece. */
  bill: { total: number; before: number } | null;
  busy: boolean;
  onClose: () => void;
  onSettle: () => void;
  onReopen: () => void;
  /** Send the one who owes a reminder (only asked for money still to come). */
  onRemind: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const lent = debt.direction === "lent";
  const state = debt.settled ? null : dueState(debt, today);
  const lines: [string, string][] = [[lent ? t("ধার দেওয়ার তারিখ", "Lent on") : t("ধার নেওয়ার তারিখ", "Borrowed on"), shortDate(debt.occurred_on, lang)]];
  if (debt.wallet) lines.push([lent ? t("যে ওয়ালেট থেকে", "From wallet") : t("যে ওয়ালেটে", "Into wallet"), walletLabel(walletMeta(debt.wallet), lang)]);
  if (debt.due_on && !debt.settled)
    lines.push([
      t("ফেরতের তারিখ", "Pay-back date"),
      `${shortDate(debt.due_on, lang)}${state === "overdue" ? ` · ${t("পার হয়েছে", "past")}` : state === "today" ? ` · ${t("আজ", "today")}` : ""}`,
    ]);
  if (debt.settled)
    lines.push([
      lent ? t("ফেরত এসেছে", "Came back into") : t("দেওয়া হয়েছে", "Paid from"),
      debt.settled_wallet ? walletLabel(walletMeta(debt.settled_wallet), lang) : t("ওয়ালেটে নয়", "No wallet"),
    ]);
  if (bill) {
    lines.push([t("পুরো বিল", "The whole bill"), money(bill.total)]);
    if (bill.before > 0) lines.push([t("একই বিলের", "Of the same bill"), lent ? t(`${money(bill.before)} আগে পেয়েছি`, `${money(bill.before)} came back earlier`) : t(`${money(bill.before)} আগে দিয়েছি`, `${money(bill.before)} paid earlier`)]);
  }
  const side = "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-slate-200 transition disabled:opacity-60";
  return (
    <Sheet title={debt.person} onClose={onClose} tall={false}>
      <div className="space-y-4 px-5 pb-5 pt-4">
        <div className="flex items-end justify-between gap-3">
          <p className="min-w-0 text-xs text-slate-500">
            <span className="block truncate text-sm font-bold text-slate-900">{debt.note || t("ধার/বাকি", "Due")}</span>
            {debt.settled ? t("পরিশোধিত", "Settled") : lent ? t("এখনো পাবো", "Still to receive") : t("এখনো দেবো", "Still to pay")}
          </p>
          <span className={`font-num shrink-0 text-2xl font-extrabold ${debt.settled ? "text-slate-500" : lent ? "text-emerald-600" : "text-rose-600"}`}>{money(debt.amount)}</span>
        </div>
        <dl className="divide-y divide-slate-100 border-y border-slate-100">
          {lines.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2.5 text-[13px]">
              <dt className="text-slate-500">{k}</dt>
              <dd className="font-num text-right font-semibold text-slate-900">{v}</dd>
            </div>
          ))}
        </dl>
        {lent && !debt.settled && (
          <button type="button" onClick={onRemind} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-slate-700 ring-1 ring-slate-200">
            <Send className="h-4 w-4" aria-hidden="true" />
            {t("টাকার কথা মনে করিয়ে দিন", "Send a reminder")}
          </button>
        )}
        <div className="flex gap-2">
          {debt.settled ? (
            <button type="button" disabled={busy} onClick={onReopen} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-100 text-sm font-bold text-slate-800 transition hover:bg-slate-200 disabled:opacity-60">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t("আবার চালু করুন", "Reopen")}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={onSettle} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60">
              <CheckCircle className="h-4 w-4" aria-hidden="true" />
              {lent ? t("টাকা পেয়েছি", "I got the money") : t("টাকা দিয়েছি", "I paid the money")}
            </button>
          )}
          <button type="button" onClick={onEdit} aria-label={t("এডিট", "Edit")} className={`${side} text-slate-700 hover:bg-slate-50`}>
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" disabled={busy} onClick={onDelete} aria-label={t("মুছুন", "Delete")} className={`${side} text-rose-600 hover:bg-rose-50`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function DueBadge({ state, date, lent }: { state: DueState | null; date: string; lent: boolean }) {
  const t = useT();
  const tone =
    state === "overdue" ? "bg-rose-100 text-rose-700" : state === "today" ? "bg-amber-100 text-amber-800" : state === "soon" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500";
  const label =
    state === "overdue"
      ? t(`ফেরতের তারিখ পার হয়েছে (${date})`, `Past the pay-back date (${date})`)
      : state === "today"
        ? lent
          ? t("আজ ফেরত পাওয়ার কথা", "Due back today")
          : t("আজ ফেরত দেওয়ার কথা", "To pay back today")
        : t(`ফেরত: ${date}`, `Pay back: ${date}`);
  return (
    <span className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${tone}`}>
      <AlarmClock className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function DuesClient(props: import("react").ComponentProps<typeof DuesView>) {
  useRememberScreen("dues", props);
  return <DuesShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function DuesRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="dues" fallback={children} view={(props: import("react").ComponentProps<typeof DuesView>) => <DuesShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function DuesShown(props: import("react").ComponentProps<typeof DuesView>) {
  return <DuesView {...useWaitingItems(props, applyDues)} />;
}
