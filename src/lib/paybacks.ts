import { money } from "./format";
import type { T } from "./i18n";
import type { ParsedEntry } from "./parse";
import type { DebtRow } from "./queries";

/**
 * Money paid back from the chat ("সালমান ৫০০ টাকা ফেরত দিল", "করিমকে ১০০০ ফেরত দিলাম"): which open
 * dues it settles. The person's dues that way (lent for money coming back, borrowed for money paid
 * back), oldest first: each one the money covers is settled whole, and where the money runs out
 * part of that one is (the rest stays open as a due of its own, as on the dues screen). Worked out
 * before anything is saved, so a card that can't be made says why and saves nothing.
 */
export type PaybackStep = { id: string; whole: true; wallet: string | null } | { id: string; whole: false; paid: number; wallet: string | null };

const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
const cents = (n: number) => Math.round(n * 100);

/** The person's name as their dues have it: the same name, else the one name that holds it (or it holds). */
function whose(name: string, people: string[]): string | null {
  const want = plain(name);
  if (!want) return null;
  const exact = people.find((p) => plain(p) === want);
  if (exact) return exact;
  const near = [...new Set(people.filter((p) => plain(p).includes(want) || want.includes(plain(p))))];
  return near.length === 1 ? near[0] : null;
}

export function planPaybacks(open: DebtRow[], entries: ParsedEntry[], t: T): { steps: PaybackStep[] } | { error: string } {
  // What is still open of each due, as the earlier entries of this card leave it.
  const left = new Map(open.map((d) => [d.id, d.amount]));
  const steps: PaybackStep[] = [];
  for (const e of entries) {
    if (e.type !== "debt_back" && e.type !== "debt_repaid") continue;
    const direction = e.type === "debt_back" ? "lent" : "borrowed";
    const mine = open.filter((d) => d.direction === direction);
    const person = whose(e.person ?? "", [...new Set(mine.map((d) => d.person))]);
    const name = (e.person ?? "").trim() || t("এই মানুষটি", "this person");
    if (!person) {
      return {
        error:
          direction === "lent"
            ? t(`${name}-এর কাছে খোলা কোনো পাওনা পাইনি। নামটা ঠিক আছে কি না দেখুন, বা ধারের পাতা থেকে মেটান।`, `Found no open due ${name} owes you. Check the name, or settle it on the dues screen.`)
            : t(`${name}-এর কাছে খোলা কোনো দেনা পাইনি। নামটা ঠিক আছে কি না দেখুন, বা ধারের পাতা থেকে মেটান।`, `Found no open due you owe ${name}. Check the name, or settle it on the dues screen.`),
      };
    }
    const dues = mine
      .filter((d) => d.person === person && cents(left.get(d.id) ?? 0) > 0)
      .sort((a, b) => (a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : 0));
    const total = dues.reduce((s, d) => s + (left.get(d.id) ?? 0), 0);
    if (cents(e.amount) > cents(total)) {
      return {
        error: t(
          `${person}-এর সাথে খোলা হিসাব ${money(total)}, কার্ডে ${money(e.amount)}। কার্ডে টাকার অঙ্ক ঠিক করে আবার সেভ করুন।`,
          `What is open with ${person} is ${money(total)}, the card says ${money(e.amount)}. Fix the amount on the card and save again.`,
        ),
      };
    }
    const wallet = e.wallet ?? null;
    let rest = cents(e.amount);
    for (const d of dues) {
      if (rest <= 0) break;
      const owed = cents(left.get(d.id) ?? 0);
      // A due already cut by an earlier entry of this card is a new row once saved: not touched again.
      if (owed !== cents(d.amount)) return { error: t("একই মানুষের ফেরত দুই লাইনে ভাগ করা যায় না: এক লাইনে লিখুন।", "Money paid back by one person can't be split over two lines: put it on one.") };
      if (rest >= owed) {
        steps.push({ id: d.id, whole: true, wallet });
        left.set(d.id, 0);
        rest -= owed;
      } else {
        steps.push({ id: d.id, whole: false, paid: rest / 100, wallet });
        left.set(d.id, (owed - rest) / 100);
        rest = 0;
      }
    }
  }
  return { steps };
}

/**
 * Someone owes me and I owe them too: the two sides set against each other (`offsetDues`). As much
 * as the smaller side is settled on both, oldest first, as two paybacks of that amount would; `left`
 * is where it leaves us (above 0: they still owe me; below 0: I still owe them). `open` is the
 * person's open dues, all under the one name.
 */
export function planOffset(open: DebtRow[], name: string, t: T): { amount: number; left: number; steps: PaybackStep[] } | { error: string } {
  const sum = (dir: "lent" | "borrowed") => open.filter((d) => d.direction === dir).reduce((s, d) => s + cents(d.amount), 0);
  const amount = Math.min(sum("lent"), sum("borrowed")) / 100;
  if (amount <= 0) return { error: t(`${name}-এর সাথে দুদিকে খোলা হিসাব নেই: কাটাকাটির কিছু নেই।`, `Nothing is open both ways with ${name}: nothing to set off.`) };
  const side = (type: "debt_back" | "debt_repaid"): ParsedEntry => ({ type, amount, person: name, category: "ধার", note: "", date: "" });
  const plan = planPaybacks(open, [side("debt_back"), side("debt_repaid")], t);
  if ("error" in plan) return plan;
  return { amount, left: (sum("lent") - sum("borrowed")) / 100, steps: plan.steps };
}
