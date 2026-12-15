import type { Lang } from "./i18n";

const TZ = "Asia/Dhaka";

/** Locale for Intl formatting: Bangla digits and names, or English. */
const locale = (lang: Lang) => (lang === "en" ? "en-IN" : "bn-BD");

/** A number in the page's language: Bangla digits, or Latin with Indian grouping. */
export const bn = (n: number, lang: Lang = "bn") =>
  n.toLocaleString(locale(lang), { maximumFractionDigits: 2 });

export const taka = (n: number, lang: Lang = "bn") => `৳ ${bn(n, lang)}`;

/**
 * Card amounts in the app's look: Latin digits, Indian grouping, e.g. "৳ 12,500". Paisa show
 * when there are any ("৳ 10.5"), so the amounts in a list add up to the total shown under them.
 */
export const money = (n: number) =>
  `${n < 0 ? "-" : ""}৳ ${Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const SHORT_MONTHS = ["জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];
const SHORT_MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortMonths = (lang: Lang) => (lang === "en" ? SHORT_MONTHS_EN : SHORT_MONTHS);

/** "৬ ডিসে" (or "6 Dec") from YYYY-MM-DD: the day in the page's digits, as the month is. */
export const shortDate = (date: string, lang: Lang = "bn") =>
  `${bn(Number(date.slice(8, 10)), lang)} ${shortMonths(lang)[Number(date.slice(5, 7)) - 1] ?? ""}`;

/** "ডিসে '২৬" (or "Dec '26") from YYYY-MM, for the month picker. */
export const shortMonth = (month: string, lang: Lang = "bn") =>
  `${shortMonths(lang)[Number(month.slice(5, 7)) - 1]} '${bn(Number(month.slice(2, 4)), lang)}`.replace(/,/g, "");

/** Today as YYYY-MM-DD in Dhaka time. */
export const todayDhaka = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

/** Current month as YYYY-MM in Dhaka time. */
export const currentMonth = () => todayDhaka().slice(0, 7);

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** A real YYYY-MM-DD date. */
export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** [first day, first day of next month) as YYYY-MM-DD, for range queries. */
export function monthRange(month: string): [string, string] {
  return [`${month}-01`, `${shiftMonth(month, 1)}-01`];
}

/** Last day of a month, YYYY-MM-DD. */
export function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

export function monthLabel(month: string, lang: Lang = "bn") {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString(lang === "en" ? "en-GB" : "bn-BD", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function dayLabel(date: string, lang: Lang = "bn") {
  const today = todayDhaka();
  const yesterday = new Date(`${today}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (date === today) return lang === "en" ? "Today" : "আজ";
  if (date === yesterday.toISOString().slice(0, 10)) return lang === "en" ? "Yesterday" : "গতকাল";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === "en" ? "en-GB" : "bn-BD", {
    day: "numeric",
    month: "long",
    weekday: "long",
    timeZone: "UTC",
  });
}

const WEEKDAYS: Record<string, string> = {
  Sun: "রবিবার",
  Mon: "সোমবার",
  Tue: "মঙ্গলবার",
  Wed: "বুধবার",
  Thu: "বৃহস্পতিবার",
  Fri: "শুক্রবার",
  Sat: "শনিবার",
};
const MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

/** "রবিবার, ৭ ডিসেম্বর" (or "Sunday, 7 December") for a YYYY-MM-DD date. */
export function weekdayLine(date: string, lang: Lang = "bn") {
  if (lang === "en") {
    return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  }
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" }).format(
    new Date(`${date}T12:00:00Z`),
  );
  const [, m, d] = date.split("-").map(Number);
  return `${WEEKDAYS[weekday] ?? ""}, ${bn(d)} ${MONTHS[m - 1]}`;
}
