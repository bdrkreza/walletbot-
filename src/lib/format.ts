const TZ = "Asia/Dhaka";

export const bn = (n: number) =>
  n.toLocaleString("bn-BD", { maximumFractionDigits: 2 });

export const taka = (n: number) => `৳ ${bn(n)}`;

/** Card amounts in the app's look: Latin digits, Indian grouping, e.g. "৳ 12,500". */
export const money = (n: number) =>
  `${n < 0 ? "-" : ""}৳ ${Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const SHORT_MONTHS = ["জানু", "ফেব্রু", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টে", "অক্টো", "নভে", "ডিসে"];

/** "6 ডিসে" from YYYY-MM-DD. */
export const shortDate = (date: string) =>
  `${Number(date.slice(8, 10))} ${SHORT_MONTHS[Number(date.slice(5, 7)) - 1] ?? ""}`;

/** "ডিসে '২৬" from YYYY-MM, for the month picker. */
export const shortMonth = (month: string) =>
  `${SHORT_MONTHS[Number(month.slice(5, 7)) - 1]} '${bn(Number(month.slice(2, 4)))}`.replace(/,/g, "");

/** Today as YYYY-MM-DD in Dhaka time. */
export const todayDhaka = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

/** Current month as YYYY-MM in Dhaka time. */
export const currentMonth = () => todayDhaka().slice(0, 7);

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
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

export function monthLabel(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("bn-BD", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function dayLabel(date: string) {
  const today = todayDhaka();
  const yesterday = new Date(`${today}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (date === today) return "আজ";
  if (date === yesterday.toISOString().slice(0, 10)) return "গতকাল";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("bn-BD", {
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

/** "রবিবার, ৭ ডিসেম্বর" for a YYYY-MM-DD date. */
export function weekdayLine(date: string) {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short" }).format(
    new Date(`${date}T12:00:00Z`),
  );
  const [, m, d] = date.split("-").map(Number);
  return `${WEEKDAYS[weekday] ?? ""}, ${bn(d)} ${MONTHS[m - 1]}`;
}
