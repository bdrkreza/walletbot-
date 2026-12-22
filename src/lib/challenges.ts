/**
 * Days without spending, and savings challenges (/challenges). Pure, so the screen and the tests
 * work it out the same way.
 *
 * A day "without spending" is a day with no expense written down. Days before the first entry
 * ever written are not counted: the app can't know about them.
 */

export type ChallengeKind = "nospend" | "cap" | "save";
export const CHALLENGE_KINDS: readonly ChallengeKind[] = ["nospend", "cap", "save"];
export const isChallengeKind = (v: unknown): v is ChallengeKind => typeof v === "string" && (CHALLENGE_KINDS as readonly string[]).includes(v);

/** Longest a challenge may run, in days. */
export const MAX_DAYS = 366;

export interface Challenge {
  id: string;
  kind: ChallengeKind;
  name: string;
  /** First and last day, both counted. */
  start: string;
  end: string;
  /**
   * nospend: the days without spending to reach; cap: the most to spend in `category`;
   * save: unused (the sum follows from `step` and the weeks).
   */
  target: number;
  /** cap only: the category kept under `target`. */
  category: string | null;
  /** save only: week 1 puts this much aside, week 2 twice as much, and so on. */
  step: number | null;
  /** save only: the weeks (from 1) marked as put aside. */
  ticks: number[];
}

/** What was spent on a day in a category (one row per day and category is enough). */
export interface DaySpend {
  date: string;
  category: string;
  amount: number;
}

const DAY = 86_400_000;
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);
export const addDays = (date: string, n: number) => new Date(at(date) + n * DAY).toISOString().slice(0, 10);
/** Days from `a` to `b`, both counted (0 when `b` is before `a`). */
export const daysIn = (a: string, b: string) => Math.max(0, Math.round((at(b) - at(a)) / DAY) + 1);
const later = (a: string, b: string) => (a > b ? a : b);
const sooner = (a: string, b: string) => (a < b ? a : b);

/** The days something was spent on. */
export function spentDays(spend: DaySpend[]): Set<string> {
  const out = new Set<string>();
  for (const s of spend) if (s.amount > 0) out.add(s.date);
  return out;
}

export interface Streak {
  /** Days in a row without spending, up to today (today counted while nothing is spent). */
  current: number;
  /** The longest such run in the last year. */
  best: number;
  /** Nothing spent today so far. */
  todayFree: boolean;
  /** Days without spending this month, today included when free so far. */
  monthFree: number;
  /** The last 30 days, oldest first: null for a day before the first entry. */
  last30: { date: string; free: boolean | null }[];
}

/** Runs of days without spending. `since` is the first day anything was written down. */
export function streakOf(spent: Set<string>, today: string, since: string | null): Streak {
  const first = since ?? today;
  let current = 0;
  for (let d = today; d >= first && !spent.has(d); d = addDays(d, -1)) current++;

  let best = 0;
  let run = 0;
  for (let d = later(first, addDays(today, -365)); d <= today; d = addDays(d, 1)) {
    run = spent.has(d) ? 0 : run + 1;
    if (run > best) best = run;
  }

  let monthFree = 0;
  for (let d = later(first, `${today.slice(0, 7)}-01`); d <= today; d = addDays(d, 1)) if (!spent.has(d)) monthFree++;

  const last30: Streak["last30"] = [];
  for (let i = 29; i >= 0; i--) {
    const d = addDays(today, -i);
    last30.push({ date: d, free: d < first ? null : !spent.has(d) });
  }
  return { current, best, todayFree: !spent.has(today), monthFree, last30 };
}

/**
 * The run of days without spending up to today, from a month's entries alone (Home): null when
 * the run reaches back past `from`, so the month can't tell how long it is.
 */
export function runInMonth(spentDates: Iterable<string>, today: string, from: string): number | null {
  const spent = new Set(spentDates);
  let n = 0;
  for (let d = today; !spent.has(d); d = addDays(d, -1)) {
    if (d < from) return null;
    n++;
  }
  return n;
}

/** Weeks a weekly savings challenge runs (a part week counts). */
export const weeksOf = (start: string, end: string) => Math.max(1, Math.ceil(daysIn(start, end) / 7));
/** What a weekly savings challenge puts aside in all: step × (1 + 2 + … + weeks). */
export const saveTotal = (step: number, weeks: number) => Math.round(step * ((weeks * (weeks + 1)) / 2) * 100) / 100;

export type ChallengeStatus = "upcoming" | "on" | "done" | "failed" | "over";

export interface ChallengeState {
  status: ChallengeStatus;
  /** Days without spending so far (nospend), spent (cap), put aside (save). */
  have: number;
  /** The days to reach (nospend), the most to spend (cap), the sum to put aside (save). */
  need: number;
  /** Days still to come, today included (0 once over). */
  daysLeft: number;
  /** cap: what may still be spent each day, today included. */
  perDay: number | null;
  /** save: this week's number and amount, and the weeks gone by not marked yet. */
  week: number | null;
  weekAmount: number | null;
  behind: number[];
}

/** Where a challenge stands today. */
export function challengeState(c: Challenge, spend: DaySpend[], today: string): ChallengeState {
  const upto = sooner(c.end, today);
  const daysLeft = today > c.end ? 0 : daysIn(later(today, c.start), c.end);
  const base = { daysLeft, perDay: null, week: null, weekAmount: null, behind: [] as number[] };
  const ended = today > c.end;

  if (c.kind === "nospend") {
    const spent = spentDays(spend);
    let have = 0;
    for (let d = c.start; d <= upto; d = addDays(d, 1)) if (!spent.has(d)) have++;
    const need = c.target;
    // Days after today that could still be free.
    const ahead = ended ? 0 : today < c.start ? daysIn(c.start, c.end) : daysIn(addDays(today, 1), c.end);
    const status: ChallengeStatus = today < c.start ? "upcoming" : have >= need ? "done" : have + ahead < need ? "failed" : "on";
    return { ...base, status, have, need };
  }

  if (c.kind === "cap") {
    let have = 0;
    for (const s of spend) if (s.category === c.category && s.date >= c.start && s.date <= upto) have += s.amount;
    have = Math.round(have * 100) / 100;
    const need = c.target;
    const status: ChallengeStatus = today < c.start ? "upcoming" : have > need ? "failed" : ended ? "done" : "on";
    const perDay = status === "on" && daysLeft > 0 ? Math.max(0, Math.floor((need - have) / daysLeft)) : null;
    return { ...base, status, have, need, perDay };
  }

  const step = c.step ?? 0;
  const weeks = weeksOf(c.start, c.end);
  const marked = new Set(c.ticks.filter((w) => Number.isInteger(w) && w >= 1 && w <= weeks));
  const have = Math.round([...marked].reduce((sum, w) => sum + step * w, 0) * 100) / 100;
  const need = saveTotal(step, weeks);
  const week = today < c.start ? null : Math.min(weeks, Math.floor((at(today) - at(c.start)) / DAY / 7) + 1);
  const behind: number[] = [];
  const gone = ended ? weeks : (week ?? 1) - 1;
  for (let w = 1; w <= gone; w++) if (!marked.has(w)) behind.push(w);
  const status: ChallengeStatus = today < c.start ? "upcoming" : have >= need ? "done" : ended ? "over" : "on";
  return { ...base, status, have, need, week: ended ? null : week, weekAmount: week && !ended ? Math.round(step * week * 100) / 100 : null, behind };
}

/** The challenges still running or to come first (soonest to end first), then the ended ones. */
export function challengeOrder(list: Challenge[], today: string): Challenge[] {
  return [...list].sort((a, b) => {
    const aEnded = a.end < today;
    const bEnded = b.end < today;
    if (aEnded !== bEnded) return aEnded ? 1 : -1;
    return aEnded ? b.end.localeCompare(a.end) : a.end.localeCompare(b.end);
  });
}
