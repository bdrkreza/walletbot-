import type { BudgetRow, SalarySetting } from "@/app/[lang]/(app)/budget/BudgetClient";
import type { EventView } from "@/app/[lang]/(app)/events/EventsClient";
import type { Goal } from "@/app/[lang]/(app)/goals/GoalsClient";
import type { Asset } from "@/app/[lang]/(app)/worth/WorthClient";
import type { EventInput } from "@/app/[lang]/(app)/events/actions";
import type { GoalInput } from "@/app/[lang]/(app)/goals/actions";
import type { InstallmentInput } from "@/app/[lang]/(app)/emi/actions";
import type { RecurringInput } from "@/app/[lang]/(app)/recurring/actions";
import type { WalletBalanceInput } from "@/app/[lang]/(app)/wallet-actions";
import type { AssetInput } from "@/app/[lang]/(app)/worth/actions";
import type { DepositInput } from "@/app/[lang]/(app)/deposits/actions";
import type { ChallengeInput } from "@/app/[lang]/(app)/challenges/actions";
import { isChallengeKind, type Challenge } from "./challenges";
import type { ShoppingInput } from "@/app/[lang]/(app)/shopping/actions";
import { isUnit } from "./prices";
import type { ShoppingItem } from "./shopping";
import type { RemittanceInput } from "@/app/[lang]/(app)/remittance/actions";
import type { Remittance } from "./remittance";
import type { LedgerEntryInput } from "@/app/[lang]/(app)/family/actions";
import type { LedgerEntry } from "./ledger";
import type { WarrantyInput } from "@/app/[lang]/(app)/warranty/actions";
import type { Warranty } from "./warranty";
import type { BizInput } from "@/app/[lang]/(app)/business/actions";
import { isBizKind, type BizEntry } from "./business";
import type { WishInput } from "@/app/[lang]/(app)/wishlist/actions";
import type { ReadingInput } from "@/app/[lang]/(app)/power/actions";
import type { Reading } from "./power";
import type { TripInput } from "@/app/[lang]/(app)/trip/actions";
import { cleanPeople, tripTag, type Trip } from "./trip";
import type { Wish, WishState } from "./wishlist";
import { todayDhaka } from "./format";
import { isMetal, readRates, type Metal, type MetalRates } from "./gold";
import { isDepositKind, type Deposit, type Payout } from "./deposits";
import { currentMonth, todayDhaka as currentDay } from "./format";
import type { Installment } from "./installments";
import type { QueuedItem } from "./offline-queue";
import type { OfflineActionName } from "./offline-actions";
import type { DebtRow, TransferRow, WalletTotals } from "./queries";
import type { Recurring } from "./recurring";
import { isWallet, type WalletId } from "./wallets";

/**
 * How each screen looks with one change waiting to be sent (or just sent) laid over it
 * (components/use-waiting-items). Each leaves the figures as they are when the change is already
 * in them, so one laid over the fresh figures too adds nothing twice:
 * - a new row has the id made on the phone (its `clientId`, the row's id once saved): it is
 *   added only when no row has that id yet, else it is an edit of it;
 * - edits, deletes and set values come out the same however often they are laid;
 * - money added to a goal and an installment paid carry what the phone saw (the amount, the count
 *   paid): laid only while the figures still show that.
 */

/** The arguments of a waiting call to that action, or null for any other item. */
function argsOf(item: QueuedItem, name: OfflineActionName): unknown[] | null {
  return item.kind === "action" && item.input.name === name ? item.input.args : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const wallet = (w: unknown): WalletId => (isWallet(w) ? w : "cash");
const keyOf = (input: { id?: string; clientId?: string }) => input.id ?? input.clientId ?? null;

/** A list with a row put in place of the one with its id, or added when there is none. */
function upsert<R extends { id: string }>(list: R[], id: string, make: (old: R | undefined) => R | null): R[] {
  const i = list.findIndex((x) => x.id === id);
  const row = make(i >= 0 ? list[i] : undefined);
  if (!row) return list;
  if (i < 0) return [...list, row];
  const out = list.slice();
  out[i] = row;
  return out;
}

const without = <R extends { id: string }>(list: R[], id: unknown) => (list.some((x) => x.id === id) ? list.filter((x) => x.id !== id) : list);

/** Wallets' balances (and low marks) as set in the balance sheet. */
function withBalances(totals: WalletTotals, lows: WalletTotals | null, input: WalletBalanceInput[]) {
  const t = { ...totals };
  const l = lows ? { ...lows } : null;
  for (const b of input) {
    if (!isWallet(b.wallet)) continue;
    if (b.amount === null) {
      delete t[b.wallet];
      if (l) delete l[b.wallet];
      continue;
    }
    if (b.changed || t[b.wallet] === undefined) t[b.wallet] = b.amount;
    if (l && b.low !== undefined) {
      if (b.low === null) delete l[b.wallet];
      else l[b.wallet] = b.low;
    }
  }
  return { totals: t, lows: l };
}

export function applyGoals<P extends { goals: Goal[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveGoal");
  if (a) {
    const g = a[0] as GoalInput;
    const id = keyOf(g);
    if (!id) return p;
    return {
      ...p,
      goals: upsert(p.goals, id, (old) => ({
        id,
        name: g.name,
        target: Number(g.target),
        saved: old?.saved ?? 0,
        deadline: g.deadline || null,
        color: g.color,
      })),
    };
  }
  if ((a = argsOf(item, "deleteGoal"))) return { ...p, goals: without(p.goals, a[0]) };
  if ((a = argsOf(item, "addToGoal"))) {
    const [id, change, seen] = a as [string, number, number | undefined];
    return {
      ...p,
      goals: upsert(p.goals, id, (old) =>
        !old || (seen !== undefined && round2(old.saved) !== round2(seen)) ? (old ?? null) : { ...old, saved: Math.max(0, round2(old.saved + Number(change))) },
      ),
    };
  }
  return p;
}

export function applyInstallments<P extends { items: Installment[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveInstallment");
  if (a) {
    const x = a[0] as InstallmentInput;
    const id = keyOf(x);
    if (!id) return p;
    return {
      ...p,
      items: upsert(p.items, id, (old) => {
        const monthly = Number(x.monthly);
        const paidCount = Number(x.paidCount);
        return {
          id,
          name: x.name,
          monthly,
          months: Number(x.months),
          paidCount,
          paidAmount: old ? Math.max(0, old.paidAmount + (paidCount - old.paidCount) * monthly) : paidCount * monthly,
          startMonth: x.startMonth,
          day: Number(x.day),
          category: x.category,
          sub: x.sub,
          wallet: wallet(x.wallet),
        };
      }),
    };
  }
  if ((a = argsOf(item, "deleteInstallment"))) return { ...p, items: without(p.items, a[0]) };
  if ((a = argsOf(item, "payInstallment"))) {
    const [id, amount, , seen] = a as [string, number, string, number | undefined];
    return {
      ...p,
      items: upsert(p.items, id, (old) =>
        !old || (seen !== undefined && old.paidCount !== seen) || old.paidCount >= old.months
          ? (old ?? null)
          : { ...old, paidCount: old.paidCount + 1, paidAmount: round2(old.paidAmount + Number(amount)) },
      ),
    };
  }
  return p;
}

export function applyRecurring<P extends { items: Recurring[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveRecurring");
  if (a) {
    const r = a[0] as RecurringInput;
    const id = keyOf(r);
    if (!id) return p;
    return {
      ...p,
      items: upsert(p.items, id, (old) => ({
        id,
        kind: r.kind,
        amount: Number(r.amount),
        category: r.category,
        sub: r.sub,
        wallet: wallet(r.wallet),
        note: r.note || null,
        day: Number(r.day),
        // One found by lib/repeats whose month is already written down starts next month.
        lastMonth: old?.lastMonth ?? (r.paidThisMonth ? currentMonth() : null),
        active: old?.active ?? true,
      })),
    };
  }
  if ((a = argsOf(item, "setRecurringActive"))) {
    const [id, active] = a as [string, boolean];
    return { ...p, items: upsert(p.items, id, (old) => (old ? { ...old, active: !!active } : null)) };
  }
  if ((a = argsOf(item, "deleteRecurring"))) return { ...p, items: without(p.items, a[0]) };
  return p;
}

export function applyEvents<P extends { events: EventView[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveEvent");
  if (a) {
    const e = a[0] as EventInput;
    const id = keyOf(e);
    if (!id) return p;
    const tag = e.tag.trim().replace(/^#/, "");
    return {
      ...p,
      // What is spent in it is counted again by the server; until then, what was counted before.
      events: upsert(p.events, id, (old) => ({
        id,
        name: e.name,
        budget: Number(e.budget),
        startOn: e.startOn,
        endOn: e.endOn,
        categories: e.categories,
        tag: tag || null,
        spent: old?.spent ?? 0,
        count: old?.count ?? 0,
        cats: old?.cats ?? [],
      })),
    };
  }
  if ((a = argsOf(item, "deleteEvent"))) return { ...p, events: without(p.events, a[0]) };
  return p;
}

/** A savings scheme saved or deleted on this phone, on any screen that lists them (/deposits, /worth). */
export function applyDeposits<P extends { deposits: Deposit[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveDeposit");
  if (a) {
    const x = a[0] as DepositInput;
    const id = keyOf(x);
    if (!id || !isDepositKind(x.kind)) return p;
    return {
      ...p,
      deposits: upsert(p.deposits, id, () => ({
        id,
        kind: x.kind as Deposit["kind"],
        name: x.name,
        amount: Number(x.amount),
        rate: Number(x.rate),
        start: x.start,
        months: Number(x.months),
        every: (x.kind === "sanchay" ? Number(x.every) : 0) as Payout,
        tax: Number(x.tax),
        closed: !!x.closed,
      })),
    };
  }
  if ((a = argsOf(item, "deleteDeposit"))) return { ...p, deposits: without(p.deposits, a[0]) };
  return p;
}

/** A challenge saved, a week marked or a challenge deleted on this phone (/challenges). */
export function applyChallenges<P extends { challenges: Challenge[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveChallenge");
  if (a) {
    const x = a[0] as ChallengeInput;
    const id = keyOf(x);
    if (!id || !isChallengeKind(x.kind)) return p;
    return {
      ...p,
      challenges: upsert(p.challenges, id, (old) => ({
        id,
        kind: x.kind as Challenge["kind"],
        name: x.name,
        start: x.start,
        end: x.end,
        target: Number(x.target) || 0,
        category: x.category ?? null,
        step: x.step == null ? null : Number(x.step),
        ticks: old?.ticks ?? [],
      })),
    };
  }
  if ((a = argsOf(item, "markWeek"))) {
    const [id, week, on] = a as [string, number, boolean];
    return {
      ...p,
      challenges: upsert(p.challenges, id, (old) => {
        if (!old || old.ticks.includes(week) === on) return null;
        return { ...old, ticks: on ? [...old.ticks, week].sort((x, y) => x - y) : old.ticks.filter((w) => w !== week) };
      }),
    };
  }
  if ((a = argsOf(item, "deleteChallenge"))) return { ...p, challenges: without(p.challenges, a[0]) };
  return p;
}

/** A line of the business book written, changed or deleted on this phone (/business). */
export function applyBusiness<P extends { entries: BizEntry[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveBizEntry");
  if (a) {
    const x = a[0] as BizInput;
    const id = keyOf(x);
    const amount = Number(x.amount);
    if (!id || !isBizKind(x.kind) || !(amount > 0)) return p;
    const credit = (x.kind === "sale" || x.kind === "cost") && x.credit === true;
    return {
      ...p,
      entries: upsert(p.entries, id, () => ({ id, kind: x.kind, amount: round2(amount), party: x.party?.trim() || null, credit, note: x.note?.trim() || null, date: x.date })),
    };
  }
  if ((a = argsOf(item, "deleteBizEntry"))) return { ...p, entries: without(p.entries, a[0]) };
  return p;
}

/** A warranty kept, changed or deleted on this phone (/warranty). */
export function applyWarranties<P extends { warranties: Warranty[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveWarranty");
  if (a) {
    const x = a[0] as WarrantyInput;
    const id = keyOf(x);
    if (!id) return p;
    return {
      ...p,
      warranties: upsert(p.warranties, id, (old) => ({
        id,
        name: x.name,
        bought: x.bought,
        months: Number(x.months) || 1,
        seller: x.seller || null,
        amount: x.amount == null || String(x.amount) === "" ? null : Number(x.amount),
        note: x.note || null,
        tx: old?.tx ?? x.tx ?? null,
      })),
    };
  }
  if ((a = argsOf(item, "deleteWarranty"))) return { ...p, warranties: without(p.warranties, a[0]) };
  return p;
}

/** A meter reading written or deleted on this phone (/power); one a day, the latest kept. */
export function applyPower<P extends { readings: Reading[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveReading");
  if (a) {
    const x = a[0] as ReadingInput;
    const id = keyOf(x);
    if (!id) return p;
    return { ...p, readings: [...p.readings.filter((r) => r.on !== x.on && r.id !== id), { id, on: x.on, reading: Number(x.reading) }] };
  }
  if ((a = argsOf(item, "deleteReading"))) return { ...p, readings: without(p.readings, a[0]) };
  return p;
}

/**
 * A trip started, changed, ended, put on again or deleted on this phone (/trip). Started while
 * another is on, it is not laid: the server refuses it too.
 */
export function applyTrips<P extends { trips: Trip[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveTrip");
  if (a) {
    const x = a[0] as TripInput;
    const id = keyOf(x);
    if (!id) return p;
    if (!x.id && p.trips.some((t) => t.end === null && t.id !== id)) return p;
    const budget = x.budget == null || String(x.budget) === "" ? null : Number(x.budget);
    return {
      ...p,
      trips: upsert(p.trips, id, (old) => ({
        id,
        name: x.name,
        tag: old?.tag ?? tripTag(x.name),
        start: x.start,
        end: old?.end ?? null,
        budget: budget && budget > 0 ? budget : null,
        people: cleanPeople(x.people ?? []),
        duesOn: old?.duesOn ?? null,
      })),
    };
  }
  if ((a = argsOf(item, "endTrip"))) {
    const [id, end] = a as [string, string];
    return { ...p, trips: upsert(p.trips, id, (old) => (old && old.end !== end ? { ...old, end } : null)) };
  }
  if ((a = argsOf(item, "reopenTrip"))) {
    const id = a[0] as string;
    if (p.trips.some((t) => t.end === null && t.id !== id)) return p;
    return { ...p, trips: upsert(p.trips, id, (old) => (old && old.end !== null ? { ...old, end: null } : null)) };
  }
  if ((a = argsOf(item, "deleteTrip"))) return { ...p, trips: without(p.trips, a[0]) };
  return p;
}

/** A wish written, changed, decided or deleted on this phone (/wishlist). */
export function applyWishes<P extends { wishes: Wish[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveWish");
  if (a) {
    const x = a[0] as WishInput;
    const id = keyOf(x);
    if (!id) return p;
    return {
      ...p,
      wishes: upsert(p.wishes, id, (old) => ({
        id,
        name: x.name,
        amount: Number(x.amount) || 0,
        note: x.note || null,
        since: old?.since ?? todayDhaka(),
        until: x.until,
        state: old?.state ?? "waiting",
        decided: old?.decided ?? null,
      })),
    };
  }
  if ((a = argsOf(item, "decideWish"))) {
    const [id, state, until] = a as [string, WishState, string | undefined];
    return {
      ...p,
      wishes: upsert(p.wishes, id, (old) =>
        old ? { ...old, state, decided: state === "waiting" ? null : todayDhaka(), until: state === "waiting" && until ? until : old.until } : null,
      ),
    };
  }
  if ((a = argsOf(item, "deleteWish"))) return { ...p, wishes: without(p.wishes, a[0]) };
  return p;
}

/** A thing added to the shopping list, changed, ticked, deleted or cleared on this phone (/shopping). */
export function applyShopping<P extends { items: ShoppingItem[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveShoppingItem");
  if (a) {
    const x = a[0] as ShoppingInput;
    const id = keyOf(x);
    if (!id || !x.name) return p;
    const qty = x.qty == null ? null : Number(x.qty);
    return {
      ...p,
      items: upsert(p.items, id, (old) => ({
        id,
        name: x.name,
        qty,
        unit: qty !== null && isUnit(x.unit) ? x.unit : null,
        done: old?.done ?? false,
        amount: old?.amount ?? null,
        tx: old?.tx ?? null,
      })),
    };
  }
  if ((a = argsOf(item, "setBought"))) {
    const [id, done, amount, tx] = a as [string, boolean, number | null, string | null];
    return {
      ...p,
      items: upsert(p.items, id, (old) => (old ? { ...old, done, amount: done ? (amount ?? null) : null, tx: done ? (tx ?? null) : null } : null)),
    };
  }
  if ((a = argsOf(item, "deleteShoppingItem"))) return { ...p, items: without(p.items, a[0]) };
  if ((a = argsOf(item, "clearBought"))) {
    const ids = new Set(a[0] as string[]);
    return p.items.some((i) => i.done && ids.has(i.id)) ? { ...p, items: p.items.filter((i) => !(i.done && ids.has(i.id))) } : p;
  }
  return p;
}

/** A remittance saved or deleted on this phone (/remittance). */
export function applyRemittances<P extends { list: Remittance[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveRemittance");
  if (a) {
    const x = a[0] as RemittanceInput;
    const id = keyOf(x);
    if (!id) return p;
    const list = upsert(p.list, id, (old) => ({
      id,
      sender: x.sender,
      currency: x.currency,
      fx: Number(x.fx),
      rate: Number(x.rate),
      incentive: Number(x.incentive) || 0,
      date: x.date,
      wallet: wallet(x.wallet),
      tx: old?.tx ?? x.tx ?? null,
    }));
    // Newest first, as the server gives them.
    return list === p.list ? p : { ...p, list: [...list].sort((m, n) => n.date.localeCompare(m.date)) };
  }
  if ((a = argsOf(item, "deleteRemittance"))) return { ...p, list: without(p.list, a[0]) };
  return p;
}

/** A cost written in, or deleted from, a shared ledger on this phone (/family): written as oneself. */
export function applyFamily<P extends { me: string; entries: LedgerEntry[] }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "addLedgerEntry");
  if (a) {
    const x = a[0] as LedgerEntryInput;
    const id = keyOf({ clientId: x.clientId });
    if (!id || p.entries.some((e) => e.id === id)) return p;
    const made: LedgerEntry = { id, ledger: x.ledger, user: p.me, amount: Number(x.amount), category: x.category, note: x.note ?? "", date: x.date };
    return { ...p, entries: [made, ...p.entries].sort((m, n) => n.date.localeCompare(m.date)) };
  }
  if ((a = argsOf(item, "deleteLedgerEntry"))) return { ...p, entries: without(p.entries, a[0]) };
  return p;
}

export function applyWorth<P extends { assets: Asset[]; wallets: WalletTotals; deposits: Deposit[]; rates?: MetalRates; ratesOn?: string | null }>(p: P, item: QueuedItem): P {
  if (item.kind === "action" && (item.input.name === "saveDeposit" || item.input.name === "deleteDeposit")) return applyDeposits(p, item);
  let a = argsOf(item, "saveAsset");
  if (a) {
    const x = a[0] as AssetInput;
    const id = keyOf(x);
    if (!id) return p;
    const weighed = x.kind === "gold" && isMetal(x.metal) && Number(x.vori) > 0;
    return {
      ...p,
      assets: upsert(p.assets, id, () => ({ id, name: x.name, kind: x.kind as Asset["kind"], amount: Number(x.amount), vori: weighed ? Number(x.vori) : null, metal: weighed ? (x.metal as Metal) : null })),
    };
  }
  if ((a = argsOf(item, "saveMetalRates"))) return { ...p, rates: readRates(a[0]), ratesOn: currentDay() };
  if ((a = argsOf(item, "deleteAsset"))) return { ...p, assets: without(p.assets, a[0]) };
  if ((a = argsOf(item, "setWalletBalances"))) return { ...p, wallets: withBalances(p.wallets, null, a[0] as WalletBalanceInput[]).totals };
  return p;
}

export function applyBudget<P extends { rows: BudgetRow[]; monthlyBudget: number | null; salary: SalarySetting }>(p: P, item: QueuedItem): P {
  let a = argsOf(item, "saveBudget");
  if (a) {
    const [name, amount] = a as [string, number | null];
    if (!p.rows.some((r) => r.name === name)) return p;
    return { ...p, rows: p.rows.map((r) => (r.name === name ? { ...r, budget: amount } : r)) };
  }
  if ((a = argsOf(item, "saveMonthlyBudget"))) return { ...p, monthlyBudget: a[0] as number | null };
  if ((a = argsOf(item, "saveSalary"))) {
    const [amount, day] = a as [number | null, number];
    return { ...p, salary: { amount, day: amount === null ? null : day } };
  }
  return p;
}

/** A due added (from the entry sheet's "due" tab): on the list at once. */
export function applyDues<D extends DebtRow & { settled: boolean }, P extends { debts: D[] }>(p: P, item: QueuedItem): P {
  if (item.kind !== "entry" || item.input.mode !== "due" || item.input.id) return p;
  if (p.debts.some((d) => d.id === item.id)) return p;
  const e = item.input;
  const debt = {
    id: item.id,
    person: e.person ?? "",
    direction: e.direction ?? "lent",
    amount: Number(e.amount),
    note: e.note || null,
    occurred_on: e.date,
    due_on: e.dueOn || null,
    wallet: isWallet(e.wallet) ? e.wallet : null,
    settled_wallet: null,
    part_of: null,
    settled: false,
  } as D;
  return { ...p, debts: [debt, ...p.debts] };
}

/**
 * Home: a transfer made (on the list of the month it is in, and in its wallets' balances) and
 * the wallets' balances as set.
 */
export function applyHome<P extends { transfers: TransferRow[]; totals: WalletTotals; lows: WalletTotals; month: string | null }>(p: P, item: QueuedItem): P {
  if (item.kind === "transfer") {
    const x = item.input;
    if (p.transfers.some((r) => r.id === item.id) || !isWallet(x.from) || !isWallet(x.to)) return p;
    if (x.date.slice(0, 7) !== (p.month ?? currentMonth())) return p;
    const amount = Number(x.amount);
    const fee = Number(x.fee || 0);
    const totals = { ...p.totals };
    if (totals[x.from] !== undefined) totals[x.from] = round2((totals[x.from] ?? 0) - amount - fee);
    if (totals[x.to] !== undefined) totals[x.to] = round2((totals[x.to] ?? 0) + amount);
    const row: TransferRow = { id: item.id, from: x.from, to: x.to, amount, fee, note: x.note || null, occurred_on: x.date };
    return { ...p, totals, transfers: [row, ...p.transfers] };
  }
  const a = argsOf(item, "setWalletBalances");
  if (a) {
    const { totals, lows } = withBalances(p.totals, p.lows, a[0] as WalletBalanceInput[]);
    return { ...p, totals, lows: lows ?? p.lows };
  }
  return p;
}
