import type { DueState } from "./dues";
import { bn, monthLabel, shortDate, taka } from "./format";
import { tFor, type Lang } from "./i18n";
import { nameIn } from "./categories";
import { walletLabel, walletMeta } from "./wallets";

/**
 * The notifications behind the header's bell (table `notifications`). Each one is an event,
 * made once under its key, with the figures as they were then; the sentence is written here in
 * the reader's language, so switching language changes old notifications too.
 */
export type NoticeKind = "budget" | "due" | "low_balance" | "reminder" | "month" | "bill" | "login" | "deposit" | "insight" | "warranty" | "wish" | "restock";

export interface NoticeEvent {
  /** Names the event: a second insert with the same key is ignored. */
  key: string;
  kind: NoticeKind;
  data: Record<string, string | number | null>;
}

export interface Notice {
  id: string;
  kind: NoticeKind;
  data: Record<string, unknown>;
  /** ISO time it was made. */
  at: string;
  read: boolean;
}

/** A budget at 80% or more this month; `cat` is null for the monthly total. */
export const budgetEvent = (month: string, cat: string | null, level: "warn" | "over", pct: number, spent: number, budget: number): NoticeEvent => ({
  key: `budget:${month}:${cat ?? "*"}:${level}`,
  kind: "budget",
  data: { cat, level, pct: Math.round(pct), spent, budget },
});

/** A due whose pay-back date is near, today or past: once per date and state. */
export const dueEvent = (d: { id: string; person: string; amount: number; direction: "lent" | "borrowed"; due_on: string | null; state: DueState }): NoticeEvent => ({
  key: `due:${d.id}:${d.due_on}:${d.state}`,
  kind: "due",
  data: { person: d.person, amount: d.amount, direction: d.direction, state: d.state, due_on: d.due_on },
});

/** A wallet under its low-balance amount: once a month per wallet. */
export const lowBalanceEvent = (month: string, wallet: string, balance: number, low: number): NoticeEvent => ({
  key: `low:${wallet}:${month}`,
  kind: "low_balance",
  data: { wallet, balance, low },
});

/**
 * A month's summary, made on its last night (by /api/cron/reminder). Spending only: a notice is
 * read on the lock screen and over a shoulder, so income is neither kept in it nor shown.
 */
export const monthEvent = (month: string, expense: number): NoticeEvent => ({ key: `month:${month}`, kind: "month", data: { month, expense } });

/** Repeating expenses that fall due on `date` (tomorrow, when made by /api/cron/reminder). */
export const billEvent = (date: string, first: string, count: number, total: number): NoticeEvent => ({ key: `bill:${date}`, kind: "bill", data: { date, first, count, total } });

/**
 * Savings schemes with something on `date` (tomorrow, when made by /api/cron/reminder): a DPS
 * installment to pay, a profit payment or a scheme's end. `what` is the first one's kind.
 */
export const depositEvent = (date: string, name: string, what: string, count: number, total: number): NoticeEvent => ({
  key: `deposit:${date}`,
  kind: "deposit",
  data: { date, name, what, count, total },
});

/**
 * Warranties running out (made by /api/cron/reminder): "month" a month before, "tomorrow" the
 * night before. `name` is the first one's; once per account per night.
 */
export const warrantyEvent = (date: string, name: string, stage: "month" | "tomorrow", count: number): NoticeEvent => ({
  key: `warranty:${date}`,
  kind: "warranty",
  data: { name, stage, count },
});

/** Wishes whose wait ends tonight (made by /api/cron/reminder); `name` is the first one's. */
export const wishEvent = (date: string, name: string, count: number): NoticeEvent => ({ key: `wish:${date}`, kind: "wish", data: { name, count } });

/** Things bought again and again that will be needed tomorrow (lib/restock, made by /api/cron/reminder). */
export const restockEvent = (date: string, name: string, count: number): NoticeEvent => ({ key: `restock:${date}`, kind: "restock", data: { name, count } });

/** The week's advice (made on Friday night by /api/cron/reminder): its first line goes in the bell. */
export const insightEvent = (week: string, line: string): NoticeEvent => ({ key: `insight:${week}`, kind: "insight", data: { week, line } });

/** A login on a phone or browser the account had not been used on (`device` is its row's id). */
export const loginEvent = (device: string, label: string): NoticeEvent => ({ key: `login:${device}`, kind: "login", data: { label } });

/** The nightly "nothing written down today" reminder (made by /api/cron/reminder). */
export const reminderEvent = (date: string): NoticeEvent => ({ key: `reminder:${date}`, kind: "reminder", data: { date } });

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** "৯ ডিসে" (or "9 Dec"). */
const dateIn = (date: string, lang: Lang) => shortDate(date, lang);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export interface NoticeView {
  title: string;
  body: string;
  href: string;
  tone: "rose" | "amber" | "emerald";
}

/** What a notification says and where tapping it goes. */
export function noticeView(n: Notice, lang: Lang): NoticeView {
  const t = tFor(lang);
  const d = n.data;
  switch (n.kind) {
    case "budget": {
      const name = d.cat ? nameIn(str(d.cat), lang) : t("মাসের মোট বাজেট", "Monthly total budget");
      const pct = bn(num(d.pct), lang);
      return {
        title: d.level === "over" ? t(`${name}: বাজেট ছাড়িয়ে গেছে`, `${name}: over budget`) : t(`${name}: বাজেটের ${pct}% খরচ হয়েছে`, `${name}: ${pct}% of budget spent`),
        body: t(`ব্যয় ${taka(num(d.spent), lang)} / সীমা ${taka(num(d.budget), lang)}`, `Spent ${taka(num(d.spent), lang)} of ${taka(num(d.budget), lang)}`),
        href: "/budget",
        tone: d.level === "over" ? "rose" : "amber",
      };
    }
    case "due": {
      const lent = d.direction === "lent";
      const date = str(d.due_on) ? dateIn(str(d.due_on), lang) : "";
      const body =
        d.state === "overdue"
          ? lent
            ? t(`ফেরত পাওয়ার তারিখ (${date}) পেরিয়ে গেছে`, `Was due back to you on ${date}`)
            : t(`ফেরত দেওয়ার তারিখ (${date}) পেরিয়ে গেছে`, `Was due to be paid back on ${date}`)
          : d.state === "today"
            ? lent
              ? t("আজ ফেরত পাওয়ার দিন", "Due back to you today")
              : t("আজ ফেরত দেওয়ার দিন", "Due to be paid back today")
            : lent
              ? t(`${date} ফেরত পাওয়ার দিন`, `Due back to you on ${date}`)
              : t(`${date} ফেরত দেওয়ার দিন`, `Due to be paid back on ${date}`);
      return {
        title: `${str(d.person)}: ${taka(num(d.amount), lang)}`,
        body,
        href: "/dues",
        tone: d.state === "overdue" ? "rose" : "amber",
      };
    }
    case "low_balance": {
      const name = walletLabel(walletMeta(str(d.wallet)), lang);
      return {
        title: t(`${name}-এ টাকা কমে গেছে`, `${name} is running low`),
        body: t(`মাত্র ${taka(num(d.balance), lang)} আছে (সতর্কতা ${taka(num(d.low), lang)}-এর নিচে)`, `Only ${taka(num(d.balance), lang)} left (alert under ${taka(num(d.low), lang)})`),
        href: "/balance",
        tone: "amber",
      };
    }
    case "bill": {
      const first = nameIn(str(d.first), lang);
      const more = num(d.count) - 1;
      return {
        title: t(`${dateIn(str(d.date), lang)}: নিয়মিত খরচের দিন`, `${dateIn(str(d.date), lang)}: repeating expenses due`),
        body: t(
          `${first}${more > 0 ? ` ও আরো ${bn(more, lang)}টি` : ""}, মোট ${taka(num(d.total), lang)}`,
          `${first}${more > 0 ? ` and ${more} more` : ""}, ${taka(num(d.total), lang)} in all`,
        ),
        href: "/recurring",
        tone: "amber",
      };
    }
    case "month":
      return {
        title: t(`${monthLabel(str(d.month), lang)} কেমন গেল`, `How ${monthLabel(str(d.month), lang)} went`),
        body: t(`এ মাসে খরচ ${taka(num(d.expense), lang)}`, `Spent ${taka(num(d.expense), lang)} in the month`),
        href: `/dashboard?m=${str(d.month)}`,
        tone: "emerald",
      };
    case "deposit": {
      const more = num(d.count) - 1;
      const name = `${str(d.name)}${more > 0 ? t(` ও আরো ${bn(more, lang)}টি`, ` and ${more} more`) : ""}`;
      const when = dateIn(str(d.date), lang);
      const amount = taka(num(d.total), lang);
      return {
        title:
          d.what === "installment"
            ? t(`${when}: DPS-এর কিস্তির দিন`, `${when}: DPS installment due`)
            : d.what === "profit"
              ? t(`${when}: সঞ্চয়পত্রের মুনাফা আসবে`, `${when}: savings certificate profit`)
              : t(`${when}: সঞ্চয়ের মেয়াদ শেষ`, `${when}: a savings scheme ends`),
        body: t(`${name}, ${amount}`, `${name}, ${amount}`),
        href: "/deposits",
        tone: d.what === "installment" ? "amber" : "emerald",
      };
    }
    case "insight":
      return {
        title: t("এ সপ্তাহের পরামর্শ", "This week's advice"),
        body: str(d.line),
        href: "/",
        tone: "emerald",
      };
    case "warranty": {
      const more = num(d.count) - 1;
      const name = `${str(d.name)}${more > 0 ? t(` ও আরো ${bn(more, lang)}টি`, ` and ${more} more`) : ""}`;
      return {
        title: d.stage === "tomorrow" ? t(`${name}: ওয়ারেন্টি কাল শেষ`, `${name}: warranty ends tomorrow`) : t(`${name}: ওয়ারেন্টি এক মাস পরে শেষ`, `${name}: warranty ends in a month`),
        body: t("কোনো সমস্যা থাকলে ওয়ারেন্টি থাকতেই সারিয়ে নিন", "Anything wrong? Get it fixed while it's covered"),
        href: "/warranty",
        tone: "amber",
      };
    }
    case "wish": {
      const more = num(d.count) - 1;
      const name = `${str(d.name)}${more > 0 ? t(` ও আরো ${bn(more, lang)}টি`, ` and ${more} more`) : ""}`;
      return {
        title: t(`${name}: এখনও কিনতে চান?`, `${name}: still want it?`),
        body: t("ভাবার সময় শেষ। না লাগলে টাকাটা বাঁচল", "The wait is over. If you don't need it, the money is kept"),
        href: "/wishlist",
        tone: "amber",
      };
    }
    case "restock": {
      const more = num(d.count) - 1;
      const name = `${str(d.name)}${more > 0 ? t(` ও আরো ${bn(more, lang)}টি`, ` and ${more} more`) : ""}`;
      return {
        title: t(`${name}: কাল লাগতে পারে`, `${name}: may be needed tomorrow`),
        body: t("আগের কেনার হিসাবে আন্দাজ। বাজারের তালিকায় রাখুন", "Going by when you bought it before. Put it on the shopping list"),
        href: "/shopping",
        tone: "emerald",
      };
    }
    case "login":
      return {
        title: t("নতুন ফোনে লগইন হয়েছে", "Signed in on a new phone"),
        body: t(`${str(d.label)} · আপনি না হলে এখানে চেপে বাকি সব ফোন থেকে বের করে দিন`, `${str(d.label)} · Not you? Tap here to sign out everywhere else`),
        href: "/account#devices",
        tone: "rose",
      };
    default:
      return {
        title: t("সেদিন কোনো খরচ হয়েছিল?", "Anything spent that day?"),
        body: t("রাতের রিমাইন্ডার: সারাদিনে কিছু লেখা হয়নি", "Nightly reminder: nothing was written down that day"),
        href: "/?add=expense",
        tone: "emerald",
      };
  }
}

const TZ = "Asia/Dhaka";
const dhakaDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));

/** "সকাল ১০:৩০" (or "10:30 am") today, "গতকাল" yesterday, else a short date. */
export function noticeTime(at: string, lang: Lang, now = Date.now()): string {
  const ms = Date.parse(at);
  if (Number.isNaN(ms)) return "";
  const day = dhakaDay(ms);
  if (day === dhakaDay(now)) {
    const [hour, minute] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ })
      .format(new Date(ms))
      .split(":")
      .map(Number);
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    const mm = String(minute).padStart(2, "0");
    if (lang === "en") return `${h12}:${mm} ${hour < 12 ? "am" : "pm"}`;
    const period = hour < 4 ? "রাত" : hour < 6 ? "ভোর" : hour < 12 ? "সকাল" : hour < 15 ? "দুপুর" : hour < 18 ? "বিকাল" : hour < 20 ? "সন্ধ্যা" : "রাত";
    return `${period} ${bn(h12)}:${mm.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])}`;
  }
  if (day === dhakaDay(now - 86_400_000)) return lang === "en" ? "Yesterday" : "গতকাল";
  return dateIn(day, lang);
}
