/*
 * Shopping lists and money in notes. A list is kept in the note's own text, one item a line:
 * "- [ ] চাল ৮০০" to buy, "- [x] ডাল ১৫০" bought. So saving, the offline outbox, undo and search
 * work on lists as on any note, and the database needs nothing new.
 */

export interface ListItem {
  done: boolean;
  text: string;
}

const ITEM = /^\s*- \[( |x|X)\] ?(.*)$/;

export const isItem = (line: string) => ITEM.test(line);

/** Whether the note is a list: any line written as an item. */
export const isList = (body: string) => body.split("\n").some(isItem);

/** The note's lines as items; a plain line in a list counts as an item to buy. */
export function itemsOf(body: string): ListItem[] {
  return body.split("\n").map((line) => {
    const m = ITEM.exec(line);
    return m ? { done: m[1] !== " ", text: m[2] } : { done: false, text: line };
  });
}

export const writeItems = (items: ListItem[]) => items.map((i) => `- [${i.done ? "x" : " "}] ${i.text}`).join("\n");

/** Plain text to a list: each line that has words becomes an item. An empty note gets one empty item. */
export function toList(body: string) {
  const lines = body.split("\n").filter((l) => l.trim());
  return lines.length ? writeItems(lines.map((l) => itemsOf(l)[0])) : writeItems([{ done: false, text: "" }]);
}

/** A list back to plain text, a line per item. */
export const toText = (body: string) => itemsOf(body).map((i) => i.text).join("\n");

/** A line as people read it: "☐ চাল ৮০০", "☑ ডাল ১৫০"; plain lines as they are. */
export const readable = (line: string) => line.replace(ITEM, (_, x: string, rest: string) => `${x === " " ? "☐" : "☑"} ${rest}`);

/* ---------- Money in text ---------- */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** Words for money right after a number. */
const MONEY_AFTER = ["টাকা", "tk", "taka", "৳", "/-"];
/**
 * Words after a number that make it something other than money: weights, counts, times and
 * dates. "৫ কেজি চাল ৮০০" is ৳800, "৩ জন" is people, "১২ ডিসেম্বর" a date.
 */
const NOT_MONEY = [
  "কেজি", "kg", "গ্রাম", "gm", "লিটার", "ltr", "লি.", "টা", "টি", "পিস", "pcs", "pc", "হালি", "ডজন", "প্যাকেট", "বোতল",
  "কাপ", "বস্তা", "ফুট", "মিটার", "জন", "দিন", "মাস", "বছর", "সাল", "তারিখ", "মিনিট", "ঘণ্টা", "ঘন্টা", "am", "pm", "%",
  "নং", "no.", "তলা", "x", "×",
  "জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে",
  "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
];

interface Found {
  value: number;
  /** Said to be money ("৳", "টাকা"), not just a bare number. */
  sure: boolean;
}

/** Every number in the text that reads as an amount of money. */
function amountsIn(raw: string): Found[] {
  const text = latin(raw);
  const out: Found[] = [];
  const re = /(৳\s*)?(\d[\d,]*(?:\.\d+)?)(\s*(?:k\b|হাজার))?/gi;
  for (let m; (m = re.exec(text)); ) {
    const before = text[m.index - 1] ?? "";
    const end = m.index + m[0].length;
    const after = text.slice(end);
    // Part of a date, a time or a range: 12/12, 5:30, 10-12.
    if (/[/:\-.]/.test(before) && /\d/.test(text[m.index - 2] ?? "")) continue;
    if (/^[/:]\d/.test(after) || /^-\d/.test(after)) continue;
    const digits = m[2].replace(/,/g, "");
    // A phone or account number, not an amount.
    if (digits.replace(/\./g, "").length >= 9) continue;
    const next = after.trimStart().toLowerCase();
    const said = !!m[1] || MONEY_AFTER.some((w) => next.startsWith(w));
    if (!said && NOT_MONEY.some((w) => next.startsWith(w))) continue;
    const value = Number(digits) * (m[3] ? 1000 : 1);
    if (Number.isFinite(value) && value > 0 && value < 1e8) out.push({ value, sure: said });
  }
  return out;
}

/** The price of one list item: the amount said to be money, else the last bare number. */
export function priceOf(text: string): number | null {
  const found = amountsIn(text);
  if (!found.length) return null;
  return (found.filter((f) => f.sure).at(-1) ?? found.at(-1)!).value;
}

/** The money a plain note mentions: "শনিবার বাজার ৪৯০ টাকা, রিকশা ৬০" → 550, from 2 amounts. */
export function moneyIn(text: string): { total: number; count: number } {
  const found = amountsIn(text);
  return { total: Math.round(found.reduce((s, f) => s + f.value, 0) * 100) / 100, count: found.length };
}

export interface ListTotals {
  items: number;
  bought: number;
  /** All prices on the list, and those of the items ticked off. */
  total: number;
  boughtTotal: number;
}

export function listTotals(body: string): ListTotals {
  const items = itemsOf(body).filter((i) => i.text.trim());
  const sum = (xs: ListItem[]) => Math.round(xs.reduce((s, i) => s + (priceOf(i.text) ?? 0), 0) * 100) / 100;
  const done = items.filter((i) => i.done);
  return { items: items.length, bought: done.length, total: sum(items), boughtTotal: sum(done) };
}

/**
 * A list as one message for the AI chat: what was bought (or the whole list when nothing is
 * ticked) as a single entry for the sum, with the items named in the note.
 */
export function listForChat(title: string, body: string, lang: "bn" | "en") {
  const items = itemsOf(body).filter((i) => i.text.trim());
  const picked = items.some((i) => i.done) ? items.filter((i) => i.done) : items;
  const total = Math.round(picked.reduce((s, i) => s + (priceOf(i.text) ?? 0), 0) * 100) / 100;
  const names = picked.map((i) => i.text.trim()).join(", ");
  const what = title.trim() || (lang === "en" ? "Groceries" : "বাজার");
  if (!total) return `${what}: ${names}`;
  return lang === "en"
    ? `${what} ${total} taka in one entry (${names})`
    : `${what} ${total} টাকা, এক হিসাবে (${names})`;
}

/**
 * Puts words said into the microphone into a note. In a list each phrase (split at commas or
 * a দাঁড়ি) becomes an item to buy, filling an empty last row first. In plain text the words go
 * where the cursor was, with a space on each side when the text there has none; `at` is that
 * place, the end when not known. Gives the new text and where the cursor goes after the words.
 */
export function addSpoken(body: string, heard: string, at = body.length): { body: string; caret: number } {
  const words = heard.replace(/\s+/g, " ").trim();
  if (!words) return { body, caret: at };
  if (isList(body)) {
    const items = itemsOf(body);
    if (items.length && !items[items.length - 1].text.trim()) items.pop();
    const parts = words.split(/\s*[,،।]+\s*/).filter(Boolean);
    const next = writeItems([...items, ...parts.map((text) => ({ done: false, text }))]);
    return { body: next, caret: next.length };
  }
  const place = Math.min(Math.max(at, 0), body.length);
  const before = body.slice(0, place);
  const after = body.slice(place);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const tail = after && !/^\s/.test(after) ? " " : "";
  const inserted = `${lead}${words}${tail}`;
  return { body: before + inserted + after, caret: place + lead.length + words.length };
}
