"use client";

import { Bell, BellOff, CalendarCheck, CalendarClock, ChartPie, CheckCheck, ChevronDown, Clock, HandCoins, Hourglass, Lightbulb, MonitorSmartphone, PiggyBank, ShieldCheck, WalletMinimal, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { setIconBadge } from "@/lib/badge";
import { setHeaderScrolled } from "@/lib/status-bar";
import { markNotificationsSeen } from "@/app/[lang]/(app)/notification-actions";
import { bn, currentMonth, isMonth, shiftMonth, shortMonth } from "@/lib/format";
import { noticeTime, noticeView, type Notice, type NoticeKind, type NoticeView } from "@/lib/notifications";
import AppLogo from "./AppLogo";
import { Modal } from "./Sheet";
import { useLang, useT } from "./LangProvider";

const KIND_ICON: Record<NoticeKind, LucideIcon> = {
  budget: ChartPie,
  due: HandCoins,
  low_balance: WalletMinimal,
  reminder: Clock,
  month: CalendarCheck,
  bill: CalendarClock,
  login: MonitorSmartphone,
  deposit: PiggyBank,
  insight: Lightbulb,
  warranty: ShieldCheck,
  wish: Hourglass,
  restock: CalendarClock,
};

const TONE: Record<NoticeView["tone"], string> = {
  rose: "bg-rose-50 text-rose-600",
  amber: "bg-amber-50 text-amber-700",
  emerald: "bg-emerald-50 text-emerald-700",
};

/** Pages where the AI screen takes the whole space, header included. */
export const AI_PATHS = ["/voice", "/chat"];

export default function HeaderBar({
  name,
  hasName,
  notices,
  unread,
  stored,
}: {
  /** The user's name, or their phone/email when they have not given one. */
  name: string;
  hasName: boolean;
  /** The newest notifications, newest first. */
  notices: Notice[];
  /** How many are unseen, counting any beyond the list. */
  unread: number;
  /** False until the notifications table exists: then nothing can be marked seen. */
  stored: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Seen on this visit, before the server's next render says so.
  const [seenNow, setSeenNow] = useState(false);
  // The ones that were new when the bell was opened: still marked as new while it stays open.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [shownAt, setShownAt] = useState(0);
  // A new list from the server (after a save, say) holds the true count again.
  const [lastNotices, setLastNotices] = useState(notices);
  if (lastNotices !== notices) {
    setLastNotices(notices);
    setSeenNow(false);
  }

  const count = seenNow ? 0 : unread;
  // The same number on the app's icon, cleared once the bell has been opened.
  useEffect(() => setIconBadge(count), [count]);

  // Flat while the screen is at its top; raised (a tint, and the status bar with it) once it is
  // scrolled, so it reads as a bar the screen slides under, as Android's top bars do. Checked
  // again on each screen, which ScrollMemory may bring back scrolled.
  const [scrolled, setScrolled] = useState(false);
  const ai = AI_PATHS.includes(pathname);
  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main[data-pull]");
    if (!main || ai) return;
    const check = () => setScrolled(main.scrollTop > 2);
    // At the next frame, when the new screen is laid out for drawing anyway: read at once, its
    // scroll made the browser lay the whole screen out an extra time on every tab switch.
    const first = requestAnimationFrame(check);
    main.addEventListener("scroll", check, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      main.removeEventListener("scroll", check);
    };
  }, [pathname, ai]);
  const raised = scrolled && !ai;
  useEffect(() => setHeaderScrolled(raised), [raised]);
  useEffect(() => () => setHeaderScrolled(false), []);

  if (ai) return null;

  function openBell() {
    // Already seen on this visit: nothing is new any more, though the list still says unread.
    setFresh(seenNow ? new Set() : new Set(notices.filter((n) => !n.read).map((n) => n.id)));
    setShownAt(Date.now());
    setOpen(true);
    if (stored && count > 0) {
      setSeenNow(true);
      void markNotificationsSeen();
    }
  }

  // The header's backdrop blur makes it the containing block of positioned children,
  // so the notifications dialog is rendered next to it, not inside it.
  // Named for page transitions (globals.css): it holds still above the screens fading under it.
  return (
    <>
      <header
        style={{ viewTransitionName: "app-header" }}
        data-scrolled={raised || undefined}
        className="relative z-20 shrink-0 touch-none border-b border-slate-100 bg-white/82 transition-[background-color,border-color,box-shadow] duration-200 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-[14px] backdrop-saturate-[1.4]">
        <div className="flex items-center justify-between gap-2">
          <Link href="/account" aria-label={`${t("অ্যাকাউন্ট খুলুন", "Open account")}${name ? `: ${name}` : ""}`} className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-emerald-600 to-teal-700 text-base font-bold text-white shadow-sm">
              <AppLogo size={28} />
            </span>
            <div className="min-w-0">
              <h1 className={`truncate font-bold text-slate-900 ${hasName ? "text-base" : "font-num text-sm"}`}>
                {name || t("স্বাগতম", "Welcome")}
              </h1>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <MonthSelect />

            <button
              type="button"
              onClick={openBell}
              aria-label={
                count
                  ? t(`নোটিফিকেশন, ${bn(count)}টি নতুন`, `Notifications, ${count} new`)
                  : t("নোটিফিকেশন", "Notifications")
              }
              className="relative rounded-xl bg-slate-100 p-2 text-slate-700 transition hover:bg-slate-200/80"
            >
              <Bell className="h-4 w-4" />
              {count > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-num text-[10px] font-bold leading-none text-white ring-2 ring-white">
                  {count > 9 ? `${bn(9, lang)}+` : bn(count, lang)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>
      {open && (
        <Modal label={t("নোটিফিকেশন", "Notifications")} onClose={() => setOpen(false)}>
          <div className="mb-2 flex items-center gap-2">
            <h3 className="flex-1 text-[17px] font-bold text-slate-900">{t("নোটিফিকেশন", "Notifications")}</h3>
            {fresh.size > 0 && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600">
                {t(`${bn(fresh.size)}টি নতুন`, `${fresh.size} new`)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("বন্ধ করুন", "Close")}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition hover:bg-slate-200/80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {notices.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-slate-50 px-4 py-8 text-center">
              <BellOff className="h-6 w-6 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">{t("কোনো নোটিফিকেশন নেই", "No notifications")}</p>
              <p className="text-xs text-slate-500">
                {t("বাজেট শেষের দিকে গেলে, বাকি ফেরতের দিন এলে বা ওয়ালেটে টাকা কমলে এখানে জানাব।", "You'll hear here when a budget runs low, a due is to be paid back or a wallet runs low.")}
              </p>
            </div>
          ) : (
            <div className="no-scrollbar -mx-1 max-h-[60vh] overflow-y-auto px-1">
              {/* New first, then the ones seen before; each part keeps newest first. */}
              {(
                [
                  [t("নতুন", "New"), notices.filter((n) => fresh.has(n.id))],
                  [t("আগের", "Earlier"), notices.filter((n) => !fresh.has(n.id))],
                ] as const
              ).map(([label, list]) =>
                list.length === 0 ? null : (
                  <section key={label} aria-label={label} className="mb-1">
                    <h4 className="px-1 pb-0.5 pt-1 text-[11px] font-bold text-slate-500">{label}</h4>
                    <ul className="space-y-0.5">
                      {list.map((n) => (
                        <NoticeItem key={n.id} notice={n} isNew={fresh.has(n.id)} now={shownAt} onOpen={() => setOpen(false)} />
                      ))}
                    </ul>
                  </section>
                ),
              )}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            {fresh.size > 0 ? (
              // Opening the bell already marked them seen; this moves them down to "Earlier" too.
              <button
                type="button"
                onClick={() => setFresh(new Set())}
                className="flex min-h-9 items-center gap-1 rounded-xl px-1 text-xs font-semibold text-emerald-700 transition hover:text-emerald-800"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("সব পড়া হয়েছে", "Mark all as read")}
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700">
              {t("ঠিক আছে", "OK")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

/** One notification: its icon, what it says and when; tapping it goes where it points. */
function NoticeItem({ notice, isNew, now, onOpen }: { notice: Notice; isNew: boolean; now: number; onOpen: () => void }) {
  const t = useT();
  const lang = useLang();
  const v = noticeView(notice, lang);
  const Icon = KIND_ICON[notice.kind] ?? Bell;
  return (
    <li>
      <Link
        href={v.href}
        onClick={onOpen}
        className={`flex items-start gap-3 rounded-2xl p-2.5 transition ${isNew ? "bg-emerald-50 hover:bg-emerald-100" : "hover:bg-slate-50"}`}
      >
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONE[v.tone]}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[13px] leading-snug text-slate-900 ${isNew ? "font-bold" : "font-semibold"}`}>{v.title}</span>
          <span className="mt-0.5 block text-xs leading-snug text-slate-600">{v.body}</span>
          <span className="mt-1 block text-[11px] text-slate-500">{noticeTime(notice.at, lang, now)}</span>
        </span>
        {isNew && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-label={t("নতুন", "New")} />}
      </Link>
    </li>
  );
}

function MonthSelect() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = currentMonth();
  const m = params.get("m");
  const value = isMonth(m) ? m : now;
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(now, -i));
  if (!months.includes(value)) months.push(value);

  return (
    <div className="relative">
      <select
        aria-label={t("মাস নির্বাচন", "Select month")}
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          // A month replaces any from–to range picked on the analytics page.
          next.delete("from");
          next.delete("to");
          if (e.target.value === now) next.delete("m");
          else next.set("m", e.target.value);
          const q = next.toString();
          router.push(q ? `${pathname}?${q}` : pathname);
        }}
        className="cursor-pointer appearance-none rounded-xl border border-emerald-200/70 bg-emerald-50 py-1.5 pl-2.5 pr-6 text-xs font-semibold text-emerald-800 focus:outline-hidden"
      >
        {months.map((x) => (
          <option key={x} value={x}>
            {shortMonth(x, lang)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-700" />
    </div>
  );
}

/** Placeholder while the header's data loads; nothing on the AI screens. */
export function HeaderFallback() {
  const pathname = usePathname();
  if (AI_PATHS.includes(pathname)) return null;
  return <div className="h-16.25 shrink-0 border-b border-slate-100 bg-white/82" />;
}
