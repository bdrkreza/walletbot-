/**
 * The bill split as a talk: the app asks, the user types or says the answer. These read
 * the answers on the phone with plain rules (no AI), so it works offline and costs nothing.
 * Bangla or English, Bangla or Latin digits.
 */

const DIGITS = "০১২৩৪৫৬৭৮৯";
const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String(DIGITS.indexOf(d)));

/** "রাতের খাবার ১,২৫০ টাকা" → 1250 and "রাতের খাবার". No amount: null. */
export function readBill(text: string): { total: number; title: string } | null {
  const s = latin(text);
  const m = s.match(/\d[\d,]*(?:\.\d{1,2})?/);
  if (!m) return null;
  const total = Number(m[0].replace(/,/g, ""));
  if (!(total > 0)) return null;
  const title = s
    .replace(m[0], " ")
    .replace(/৳|টাকা|tk\b|taka\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.:\-–]+|[\s,.:\-–]+$/g, "")
    .slice(0, 60);
  return { total, title };
}

const ME_WORDS = /^(আমি|আমার|me|i|myself)$/i;
const NOT_ME = /আমি\s*(ছাড়া|বাদে|নেই|নাই)|(without|except|not)\s+me/i;

/**
 * "রাফি, সুমি আর তানভীর" (or, said aloud, "রাফি সুমি তানভীর") → the names, and whether the
 * user shares in it ("আমি ছাড়া" leaves them out). Same name twice counts once.
 */
export function readNames(text: string): { names: string[]; meIn: boolean } {
  const meIn = !NOT_ME.test(text);
  const names: string[] = [];
  const said = text.replace(NOT_ME, ",");
  // Typed with commas or "ও"/"আর", a name may have two words; said aloud there are no commas, so each word is one.
  const joined = /[,،;\n]|\s(?:ও|আর|এবং|and|&)\s/.test(said);
  for (const raw of said.split(joined ? /\s*(?:,|،|;|\n|\s(?:ও|আর|এবং|and|&)\s)\s*/ : /\s+/)) {
    const n = raw.trim().replace(/\s+/g, " ").replace(/[.।]+$/, "").slice(0, 60);
    if (!n || ME_WORDS.test(n)) continue;
    if (!names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  }
  return { names, meIn };
}

/** Whose name the answer has: the longest that fits, so "রাফিয়া" isn't taken for "রাফি". */
export function nameIn(text: string, people: string[]): string | null {
  const s = text.toLowerCase();
  return [...people].sort((a, b) => b.length - a.length).find((p) => s.includes(p.toLowerCase())) ?? null;
}

export type TalkPayer = { kind: "me" } | { kind: "one"; name: string } | { kind: "many" };

/** "আমি", "সুমি দিয়েছে", "কয়েকজন মিলে". Not understood: null. */
export function readPayer(text: string, people: string[]): TalkPayer | null {
  if (/কয়েক|কয়েক|মিলে|সবাই|several|together|split the bill/i.test(text)) return { kind: "many" };
  const who = nameIn(text, people);
  if (who) return { kind: "one", name: who };
  if (/আমি|আমার|^\s*(me|i)\b|i paid/i.test(text)) return { kind: "me" };
  return null;
}

export type TalkTweak = { kind: "times"; who: string | null; by: number } | { kind: "equal" };

/**
 * A change to the shares: "সুমি দ্বিগুণ" (twice), "রাফি অর্ধেক" (half), "তানভীর তিনগুণ",
 * "আমি দ্বিগুণ" (`who` null: the user), or "সমান" to start again from equal parts.
 */
export function readTweak(text: string, people: string[]): TalkTweak | null {
  if (/সমান|equal/i.test(text)) return { kind: "equal" };
  const by = /দ্বিগুণ|ডাবল|দুইগুণ|double|twice/i.test(text)
    ? 2
    : /তিনগুণ|তিন গুণ|triple|three times/i.test(text)
      ? 3
      : /অর্ধেক|আধা|half/i.test(text)
        ? 0.5
        : null;
  if (by === null) return null;
  const who = nameIn(text, people);
  if (who) return { kind: "times", who, by };
  if (/আমি|আমার|\bme\b|\bmy\b|\bi\b/i.test(text)) return { kind: "times", who: null, by };
  return null;
}
