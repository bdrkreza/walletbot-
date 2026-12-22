import { bn, shortDate, taka } from "./format";
import type { Lang, T } from "./i18n";
import type { DebtRow } from "./queries";

/** A due as the dues screen has it: open or settled. */
export type Due = DebtRow & { settled: boolean };

/** One person, however their name was typed: "Rahim" and "rahim " are the same. */
export const personKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

const sum = (l: { amount: number }[]) => l.reduce((s, d) => s + d.amount, 0);
/** Taka to the paisa: sums of paisa amounts can come out as 299.99999999. */
const paisa = (n: number) => Math.round(n * 100) / 100;

export interface PersonDues<D extends Due = Due> {
  key: string;
  name: string;
  dues: D[];
  /** Still open that they owe me. */
  lent: number;
  /** Still open that I owe them. */
  borrowed: number;
}

/** The dues by person, with what is still open each way; most open money first, then by name. */
export function duesByPerson<D extends Due>(list: D[]): PersonDues<D>[] {
  const groups = new Map<string, PersonDues<D>>();
  for (const d of list) {
    const key = personKey(d.person);
    const g = groups.get(key) ?? { key, name: d.person.trim(), dues: [], lent: 0, borrowed: 0 };
    g.dues.push(d);
    if (!d.settled) g[d.direction] = paisa(g[d.direction] + d.amount);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.lent + b.borrowed - (a.lent + a.borrowed) || a.name.localeCompare(b.name));
}

/**
 * One person's account as a note to send them: what each of us is to get, a line a due with its
 * day and what it was for, each side's total, one taken from the other, where that leaves us,
 * and what was settled lately and when (part payments and set-offs too), so it reads at a glance.
 * Written from the user's side ("আমি পাবো") to the person ("আপনি পাবেন").
 */
export function statementText(name: string, dues: Due[], { today, lang, t }: { today: string; lang: Lang; t: T }): string {
  const amt = (n: number) => taka(paisa(n), lang);
  const year = (date: string) => bn(Number(date.slice(0, 4)), lang).replace(/[,،]/g, "");
  const open = dues.filter((d) => !d.settled).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
  const mine = open.filter((d) => d.direction === "lent");
  const theirs = open.filter((d) => d.direction === "borrowed");
  const line = (d: Due) => `• ${shortDate(d.occurred_on, lang)}${d.note ? ` · ${d.note}` : ""} — ${amt(d.amount)}`;
  const part = (title: string, list: Due[]) =>
    list.length ? [title, ...list.map(line), t(`মোট: ${amt(sum(list))}`, `Total: ${amt(sum(list))}`), ""] : [];
  const get = sum(mine);
  const give = sum(theirs);
  const net = paisa(get - give);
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
    const piece = (d: Due) => !!d.part_of && dues.filter((x) => x.part_of === d.part_of).length > 1;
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
}
