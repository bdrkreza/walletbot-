/**
 * Travel mode (/trip): while a trip is on, every expense written is marked with the trip's tag
 * ("#coxsbazar"), so the trip's spending is found across categories and wallets. At the end, the
 * cost per head and who pays whom among the people who went, the payments that are the user's
 * written as dues. Pure, so the screen, the server and the tests work it out the same way.
 */
import { evenOut } from "./ledger";
import { tagsIn } from "./tags";

/** People on a trip besides the user. */
export const MAX_PEOPLE = 20;
/** The longest a trip's name and tag may be. */
export const NAME_MAX = 60;
export const TAG_MAX = 30;
/** Stands for the user among the people in a split: no name typed can be this. */
export const ME = "\u0000me";

export interface TripPerson {
  name: string;
  /** What they paid for the group themselves, outside the user's entries. */
  paid: number;
}

export interface Trip {
  id: string;
  name: string;
  /** Without the #, lower case. Entries carry it in their note. */
  tag: string;
  start: string;
  /** The last day; null while the trip is on. */
  end: string | null;
  budget: number | null;
  people: TripPerson[];
  /** The day the shares were written as dues, once they have been. */
  duesOn: string | null;
}

/** The trip that is on, as the phone keeps it to mark new expenses (lib/running-trip). */
export interface RunningTrip {
  id: string;
  name: string;
  tag: string;
  start: string;
}

const paisa = (n: number) => Math.round(n * 100) / 100;

/** A tag made from the trip's name: "Cox's Bazar 2027" is "coxs_bazar_2027"; any script kept. */
export function tripTag(name: string): string {
  const tag = name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{M}\p{N}_]/gu, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, TAG_MAX);
  return tag || "trip";
}

/** The note with the trip's tag added once, the note cut short if both would not fit. */
export function withTag(note: string, tag: string, most = 100): string {
  const text = note.trim();
  if (tagsIn(text).includes(tag)) return text;
  const mark = `#${tag}`;
  if (!text) return mark;
  return `${text.slice(0, Math.max(0, most - mark.length - 1)).trimEnd()} ${mark}`;
}

/** The note without the trip's tag: an entry taken off the trip. */
export function withoutTag(note: string, tag: string): string {
  const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return note
    .replace(new RegExp(`(^|\\s)#${esc}(?![\\p{L}\\p{M}\\p{N}_])`, "giu"), " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether a new expense on this day goes on the running trip: from its first day on. */
export function onTrip(trip: Pick<RunningTrip, "start"> | null, date: string): boolean {
  return !!trip && date >= trip.start;
}

/** The trip that is on, if any (one at a time). */
export function runningTrip(trips: Trip[]): Trip | null {
  return trips.find((t) => t.end === null) ?? null;
}

/** The expenses that are the trip's: marked with its tag, on its days. */
export function tripRows<R extends { kind: string; note: string | null; occurred_on: string }>(rows: R[], trip: Pick<Trip, "tag" | "start" | "end">): R[] {
  return rows.filter((r) => r.kind === "expense" && r.occurred_on >= trip.start && (trip.end === null || r.occurred_on <= trip.end) && tagsIn(r.note).includes(trip.tag));
}

export interface TripSummary {
  /** What the user paid on the trip (their entries). */
  spent: number;
  /** Days so far (or in all, once it has ended), the first and last counted. */
  days: number;
  perDay: number;
  /** Budget less what was spent; null without a budget. */
  left: number | null;
  byCategory: { name: string; amount: number }[];
}

const dayNo = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000);

/** The trip's spending so far: total, per day, against its budget, by category. */
export function tripSummary(rows: { amount: number; category: string }[], trip: Pick<Trip, "start" | "end" | "budget">, today: string): TripSummary {
  const spent = paisa(rows.reduce((s, r) => s + r.amount, 0));
  const last = trip.end ?? (today < trip.start ? trip.start : today);
  const days = Math.max(1, dayNo(last) - dayNo(trip.start) + 1);
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.category, (by.get(r.category) ?? 0) + r.amount);
  return {
    spent,
    days,
    perDay: Math.round(spent / days),
    left: trip.budget == null ? null : paisa(trip.budget - spent),
    byCategory: [...by].map(([name, amount]) => ({ name, amount: paisa(amount) })).sort((a, b) => b.amount - a.amount),
  };
}

export interface TripSplit {
  /** What the group spent in all: the user's part and what the others paid. */
  total: number;
  perHead: number;
  /** Everyone, the user first (name ME): what they paid and where it leaves them (above 0: owed). */
  people: { name: string; paid: number; balance: number }[];
  /** Who pays whom to even it out. */
  settle: { from: string; to: string; amount: number }[];
  /** The payments that are the user's, as dues: lent when they owe the user, borrowed when the user owes. */
  dues: { person: string; direction: "lent" | "borrowed"; amount: number }[];
}

/** The cost split equally among the user and the people who went. */
export function tripSplit(myPaid: number, people: TripPerson[]): TripSplit {
  const everyone = [{ name: ME, paid: paisa(myPaid) }, ...people.map((p) => ({ name: p.name, paid: paisa(Math.max(0, p.paid)) }))];
  const total = paisa(everyone.reduce((s, p) => s + p.paid, 0));
  const exact = total / everyone.length;
  const withBalance = everyone.map((p) => ({ ...p, balance: paisa(p.paid - exact) }));
  const settle = people.length ? evenOut(withBalance.map((p) => ({ user: p.name, balance: p.balance }))) : [];
  const dues = settle.flatMap((s): TripSplit["dues"] =>
    s.to === ME ? [{ person: s.from, direction: "lent" as const, amount: s.amount }] : s.from === ME ? [{ person: s.to, direction: "borrowed" as const, amount: s.amount }] : [],
  );
  return { total, perHead: Math.round(exact), people: withBalance, settle, dues };
}

/** The people as typed: names trimmed, empty ones dropped, each name once (case aside), paid not below 0. */
export function cleanPeople(people: { name?: unknown; paid?: unknown }[]): TripPerson[] {
  const seen = new Set<string>();
  const out: TripPerson[] = [];
  for (const p of people) {
    const name = String(p.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const paid = Number(p.paid);
    out.push({ name, paid: Number.isFinite(paid) && paid > 0 && paid < 1e9 ? paisa(paid) : 0 });
  }
  return out.slice(0, MAX_PEOPLE);
}
