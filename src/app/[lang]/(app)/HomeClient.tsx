"use client";

import { KeptScreen } from "@/lib/remembered-screens";
import {
  AlarmClock,
  AlertTriangle,
  Flame,
  ArrowDownCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpCircle,
  ArrowUpRight,
  CalendarClock,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  HandCoins,
  ShoppingBasket,
  CalendarHeart,
  BriefcaseBusiness,
  Landmark,
  LayoutGrid,
  MessageCircle,
  Mic,
  CopyPlus,
  ListChecks,
  MoreVertical,
  Pencil,
  PieChart,
  NotebookPen,
  PiggyBank,
  Plus,
  Receipt,
  Search,
  SlidersHorizontal,
  Split,
  Tag,
  Target,
  Trash2,
  X,
  Check,
  Users,
  Trophy,
  Plane,
  Luggage,
  Store,
  type LucideIcon,
  CalendarCheck,
  ShieldCheck,
  Hourglass,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import WalletBalanceSheet from "@/components/WalletBalanceSheet";
import CashCountSheet from "@/components/CashCountSheet";
import WalletIcon from "@/components/WalletIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { nameIn } from "@/lib/categories";
import { categoryStats } from "@/lib/category-stats";
import type { DueState } from "@/lib/dues";
import { safeSpend } from "@/lib/safe-spend";
import { useIncomeHidden } from "@/components/PrivateIncome";
import { bn, currentMonth, money, monthLabel, monthRange, shortDate, todayDhaka } from "@/lib/format";
import type { T } from "@/lib/i18n";
import { lowWallets, type TransferRow, type TxRow, type WalletTotals } from "@/lib/queries";
import { hideMoney, subscribeHideMoney } from "@/lib/hide-money";
import { notifyOnce } from "@/lib/notify";
import { dequeue, keepTransferDelete, readQueue, restoreQueued, type QueuedItem } from "@/lib/offline-queue";
import { matchesQuery } from "@/lib/tx-match";
import type { Unusual } from "@/lib/unusual";
import type { MonthSummary } from "@/lib/month-summary";
import { WALLETS, walletLabel, walletMeta, type WalletId } from "@/lib/wallets";
import { deleteTransfer } from "./transfer-actions";
import { useBackClose } from "@/lib/use-back-close";
import SwipeRow from "@/components/SwipeRow";
import { useDeleteEntry } from "@/components/use-delete-entry";
import CategoryPicker from "@/components/CategoryPicker";
import { haptic } from "@/lib/haptic";
import { deleteEntries, moveEntries } from "./entry-actions";
import { useScrollShrink } from "@/lib/use-scroll-shrink";
import { useLocalEntries } from "@/lib/use-local-entries";
import WaitingBadge from "@/components/WaitingBadge";
import InsightCard from "@/components/InsightCard";
import YearStoryCard from "@/components/YearStoryCard";
import NameCard from "@/components/NameCard";
import { keepRunning, useRunningTrip } from "@/lib/running-trip";
import type { RunningTrip } from "@/lib/trip";
import { useWaitingTransfers, usePendingRows } from "@/components/use-pending-rows";
import { useWaitingView } from "@/components/use-waiting-items";
import { applyHome } from "@/lib/waiting-apply";
import { runInMonth } from "@/lib/challenges";

const catName = (r: TxRow) => r.category?.name ?? "অন্যান্য";
const FILTERS = (t: T) =>
  [
    { key: "all", label: t("সব", "All") },
    { key: "income", label: t("আয়", "Income") },
    { key: "expense", label: t("ব্যয়", "Expense") },
  ] as const;
type Filter = ReturnType<typeof FILTERS>[number]["key"];

/** Quick actions; the first row always shows, the rest behind "আরও দেখুন". */
type Action = { label: string; icon: LucideIcon; tone: string } & (
  | { href: string }
  | { entry: "expense" | "income" | "due" | "transfer" }
);
const ACTIONS = (t: T): Action[] => [
  { label: t("ব্যয় যোগ", "Add expense"), icon: ArrowUpRight, tone: "bg-rose-50 text-rose-600", entry: "expense" },
  { label: t("আয় যোগ", "Add income"), icon: ArrowDownLeft, tone: "bg-emerald-50 text-emerald-600", entry: "income" },
  { label: t("বাকি/পাওনা", "Dues"), icon: Users, tone: "bg-amber-50 text-amber-600", entry: "due" },
  { label: t("বিল ভাগ", "Split bill"), icon: Split, tone: "bg-amber-50 text-amber-700", href: "/split" },
  { label: t("বলে হিসাব", "Voice entry"), icon: Mic, tone: "bg-emerald-600 text-white", href: "/voice" },
  { label: t("ট্রান্সফার", "Transfer"), icon: ArrowLeftRight, tone: "bg-sky-50 text-sky-600", entry: "transfer" },
  { label: t("AI চ্যাট", "AI chat"), icon: MessageCircle, tone: "bg-violet-50 text-violet-600", href: "/chat" },
  { label: t("বাজেট", "Budget"), icon: Target, tone: "bg-teal-50 text-teal-600", href: "/budget" },
  { label: t("বিশ্লেষণ", "Analytics"), icon: PieChart, tone: "bg-sky-50 text-sky-600", href: "/dashboard" },
  { label: t("খাতসমূহ", "Categories"), icon: LayoutGrid, tone: "bg-orange-50 text-orange-600", href: "/categories" },
  { label: t("নিয়মিত হিসাব", "Repeating"), icon: CalendarClock, tone: "bg-indigo-50 text-indigo-600", href: "/recurring" },
  { label: t("সামনের বিল", "Upcoming bills"), icon: CalendarRange, tone: "bg-rose-50 text-rose-600", href: "/bills" },
  { label: t("সঞ্চয়ের লক্ষ্য", "Savings goals"), icon: PiggyBank, tone: "bg-pink-50 text-pink-600", href: "/goals" },
  { label: t("মোট সম্পদ", "Net worth"), icon: Landmark, tone: "bg-emerald-50 text-emerald-700", href: "/worth" },
  { label: t("DPS/FDR", "DPS/FDR"), icon: PiggyBank, tone: "bg-pink-50 text-pink-600", href: "/deposits" },
  { label: t("নোট", "Notes"), icon: NotebookPen, tone: "bg-yellow-50 text-yellow-700", href: "/notes" },
  { label: t("কিস্তি", "EMI"), icon: Landmark, tone: "bg-sky-50 text-sky-700", href: "/emi" },
  { label: t("রিপোর্ট", "Report"), icon: FileText, tone: "bg-rose-50 text-rose-600", href: "/report" },
  { label: t("যাকাত", "Zakat"), icon: HandCoins, tone: "bg-emerald-50 text-emerald-700", href: "/zakat" },
  { label: t("আয়কর", "Income tax"), icon: Landmark, tone: "bg-indigo-50 text-indigo-600", href: "/tax" },
  { label: t("রেমিট্যান্স", "Remittance"), icon: Plane, tone: "bg-sky-50 text-sky-700", href: "/remittance" },
  { label: t("যৌথ খাতা", "Shared ledger"), icon: Users, tone: "bg-violet-50 text-violet-600", href: "/family" },
  { label: t("বাজারের তালিকা", "Shopping list"), icon: ListChecks, tone: "bg-lime-50 text-lime-700", href: "/shopping" },
  { label: t("বাজারদর", "Prices"), icon: ShoppingBasket, tone: "bg-lime-50 text-lime-700", href: "/prices" },
  { label: t("চ্যালেঞ্জ", "Challenges"), icon: Trophy, tone: "bg-amber-50 text-amber-600", href: "/challenges" },
  { label: t("ওয়ারেন্টি", "Warranties"), icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-700", href: "/warranty" },
  { label: t("ইচ্ছের তালিকা", "Wish list"), icon: Hourglass, tone: "bg-amber-50 text-amber-700", href: "/wishlist" },
  { label: t("বিদ্যুৎ বিল", "Electricity"), icon: Zap, tone: "bg-amber-50 text-amber-600", href: "/power" },
  { label: t("ভ্রমণ", "Travel"), icon: Luggage, tone: "bg-sky-50 text-sky-700", href: "/trip" },
  { label: t("দোকান ধরে খরচ", "By shop"), icon: Store, tone: "bg-teal-50 text-teal-700", href: "/shops" },
  { label: t("খরচের অভ্যাস", "Habits"), icon: CalendarHeart, tone: "bg-sky-50 text-sky-700", href: "/habits" },
  { label: t("ব্যবসার খাতা", "Business"), icon: BriefcaseBusiness, tone: "bg-indigo-50 text-indigo-600", href: "/business" },
];

/** How long a tap shows the main balance. */
const MAIN_SHOW_MS = 5000;

/** Categories shown before "আরও দেখুন". */
const CATS_FOLDED = 8;

export interface DueReminder {
  id: string;
  person: string;
  amount: number;
  direction: "lent" | "borrowed";
  state: DueState;
}

export interface DuesSummary {
  toReceive: number;
  toPay: number;
  people: number;
}

function HomeView({
  rows: serverRows,
  transfers: savedTransfers,
  totals,
  lows,
  dues,
  reminders,
  unusual,
  lastMonth = null,
  budget = null,
  insight = null,
  month,
  named,
}: {
  rows: TxRow[];
  /** This month's moves between wallets: they change wallet balances, not income or expense. */
  transfers: TransferRow[];
  /** What tracked wallets really hold now (current month only); empty when none is tracked. */
  totals: WalletTotals;
  /** Per tracked wallet: the amount it should not drop below. */
  lows: WalletTotals;
  dues: DuesSummary;
  /** Open dues past or near their pay-back date. */
  reminders: DueReminder[];
  /** Categories spent far more than usual in the last 7 days. */
  unusual: Unusual[];
  /** The month just ended, in a new month's first days. */
  lastMonth?: MonthSummary | null;
  /** The month's budget, when one is set (current month only). */
  budget?: number | null;
  /** This week's advice (current month only); `lines` null when not made yet, so the card asks for it. */
  insight?: { week: string; lines: string[] | null } | null;
  /** YYYY-MM when not the current month, to keep it in links. */
  month: string | null;
  /** The trip that is on (current month only; travel mode): kept on the phone by HomeClient. */
  trip?: RunningTrip | null;
  /** Whether the account has a name; false shows the card asking for one (undefined, a screen kept from before: not shown). */
  named?: boolean;
}) {
  const { openEntry, copyEntry, editQueued, toast, confirm } = useAppUI();
  // The month's entries from the copy kept on the phone when it is as new (lib/use-local-entries).
  const savedRows = useLocalEntries(month ?? currentMonth(), serverRows);
  const t = useT();
  const lang = useLang();
  const actions = ACTIONS(t);
  const trip = useRunningTrip();
  // Amounts start hidden when the account page's setting is on (the default, and before the
  // browser's setting is read, so they never flash). The eye shows them until the app is left.
  const hideByDefault = useSyncExternalStore(subscribeHideMoney, hideMoney, () => true);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const hidden = toggled ?? hideByDefault;
  // The main balance is never left showing, whatever the eye says: a tap shows it for a few
  // seconds (MAIN_SHOW_MS), then it hides again; leaving the app hides it at once.
  const [mainShown, setMainShown] = useState(false);
  const mainTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function tapMain() {
    clearTimeout(mainTimer.current);
    if (mainShown) return setMainShown(false);
    setMainShown(true);
    mainTimer.current = setTimeout(() => setMainShown(false), MAIN_SHOW_MS);
  }
  useEffect(() => {
    const left = () => {
      if (document.visibilityState !== "hidden") return;
      setToggled(null);
      clearTimeout(mainTimer.current);
      setMainShown(false);
    };
    document.addEventListener("visibilitychange", left);
    return () => {
      document.removeEventListener("visibilitychange", left);
      clearTimeout(mainTimer.current);
    };
  }, []);
  const [wallet, setWallet] = useState<WalletId | "all">("all");
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [countOpen, setCountOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [moreActions, setMoreActions] = useState(false);
  const [moreCats, setMoreCats] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>();
  const [menuFor, setMenuFor] = useState<string | null>(null);
  useBackClose(() => setMenuFor(null), menuFor !== null);

  const shown = (n: number) => (hidden ? "৳ •••••" : money(n));
  // With "আয় গোপন" on, an income entry's amount stays dots even when the eye is open.
  const incomeShut = useIncomeHidden();
  const shownAs = (kind: "expense" | "income", n: number) => (kind === "income" && incomeShut ? "৳ •••••" : shown(n));

  // The app icon's "খরচ যোগ" / "আয় যোগ" shortcuts open here with ?add=…: open the entry form once.
  useEffect(() => {
    const add = new URLSearchParams(window.location.search).get("add");
    if (add !== "expense" && add !== "income") return;
    window.history.replaceState(null, "", window.location.pathname);
    openEntry(add);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A system notification once a day for dues that are late or due today.
  const urgent = reminders.filter((r) => r.state !== "soon");
  useEffect(() => {
    if (urgent.length === 0) return;
    const first = urgent[0];
    const others = urgent.length - 1;
    void notifyOnce(
      "dues",
      t("বাকি/পাওনার রিমাইন্ডার", "Dues reminder"),
      t(
        `${first.person}: ${money(first.amount)} ${first.direction === "lent" ? "ফেরত পাওয়ার" : "ফেরত দেওয়ার"} সময় হয়েছে${others ? `, আরও ${bn(others)}টি` : ""}`,
        `${first.person}: ${money(first.amount)} ${first.direction === "lent" ? "is due back to you" : "is due to pay back"}${others ? `, and ${others} more` : ""}`,
      ),
      "/dues",
    );
    // Once per visit is enough; the helper also limits it to once a day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catalog = useCatalog();

  // Entries added without a connection, still waiting on this phone (lib/offline-queue): shown
  // and counted with the saved ones, marked as waiting. Once sent, the saved row has the same id,
  // so it is never shown twice. Transfers and dues aren't in this list, so they stay in the
  // offline list only. A saved entry changed offline shows as changed (marked as waiting too), and
  // one deleted offline is left out, until the change reaches the server.
  const viewedRange = monthRange(month ?? currentMonth());
  const { waiting, rows: pendingRows } = usePendingRows(savedRows, viewedRange[0], viewedRange[1]);
  // Picked entries deleted or moved in one go: shown so at once, while the server does it behind.
  // A move is laid over only while the row still has the category it was moved from, so the
  // server's fresh rows take over by themselves.
  const [bulk, setBulk] = useState<{ gone: ReadonlySet<string>; moved: ReadonlyMap<string, { from: string | null; category: string; sub: string | null }> }>(() => ({ gone: new Set(), moved: new Map() }));
  const rows =
    bulk.gone.size || bulk.moved.size
      ? pendingRows
          .filter((r) => !bulk.gone.has(r.id))
          .map((r) => {
            const m = bulk.moved.get(r.id);
            return m && (r.category?.name ?? null) === m.from ? { ...r, sub: m.sub, category: { name: m.category, color: catalog.colorFor(m.category) } } : r;
          })
      : pendingRows;
  // Without the transfers whose delete waits offline.
  const transfers = useWaitingTransfers(savedTransfers);

  function dropWaiting(item: QueuedItem) {
    dequeue(item.id);
    toast(t("১টি অফলাইন হিসাব মুছে ফেলা হলো", "1 offline entry deleted"), { label: t("ফেরান", "Undo"), run: () => restoreQueued(item) });
  }

  const scoped = wallet === "all" ? rows : rows.filter((r) => r.wallet === wallet);
  let income = 0;
  let expense = 0;
  for (const r of scoped) {
    if (r.kind === "income") income += r.amount;
    else expense += r.amount;
  }

  const balances = useMemo(() => {
    const out = new Map<WalletId, number>();
    const add = (w: WalletId, n: number) => out.set(w, (out.get(w) ?? 0) + n);
    for (const r of rows) add(r.wallet, r.kind === "income" ? r.amount : -r.amount);
    for (const x of transfers) {
      add(x.from, -x.amount);
      add(x.to, x.amount);
    }
    return out;
  }, [rows, transfers]);

  // Once the user has set real balances, a wallet shows what it holds now; until then, this
  // month's flow through it. A wallet left untracked then shows a dash.
  const tracked = Object.keys(totals).length > 0;
  const walletValue = (w: WalletId) => {
    const real = totals[w];
    if (real !== undefined) return shown(real);
    return tracked ? "—" : shown(balances.get(w) ?? 0);
  };
  const low = lowWallets({ totals, lows });
  // The main balance as it is, for the tap-to-see pill (the eye doesn't hide it: the pill does).
  const mainValue = (() => {
    if (wallet === "all") return money(tracked ? Object.values(totals).reduce((a, n) => a + (n ?? 0), 0) : income - expense);
    const real = totals[wallet];
    if (real !== undefined) return money(real);
    return tracked ? "—" : money(balances.get(wallet) ?? 0);
  })();

  // Every expense category, busiest first.
  const cats = categoryStats(catalog, scoped, "expense");
  const catHref = (name?: string) =>
    `/categories${name ? `/${catalog.slugFor(name)}` : ""}${month ? `?m=${month}` : ""}`;

  const q = query.trim().toLowerCase();
  const today = todayDhaka();
  // Days in a row without spending, from this month's entries (only when the month shows where it began).
  const noSpendRun = month ? null : runInMonth(rows.filter((r) => r.kind === "expense" && r.amount > 0).map((r) => r.occurred_on), today, `${today.slice(0, 7)}-01`);

  /** The month's expenses, or one day's, one by one in search (for the wallet picked here, if any). */
  const spentHref = (day?: string) => {
    const viewed = month ?? currentMonth();
    const [from, next] = monthRange(viewed);
    const last = new Date(`${next}T12:00:00Z`);
    last.setUTCDate(last.getUTCDate() - 1);
    const end = last.toISOString().slice(0, 10);
    const params = new URLSearchParams({ kind: "expense", from: day ?? from, to: day ?? (end < today ? end : today) });
    if (wallet !== "all") params.set("wallet", wallet);
    return `/search?${params}`;
  };
  // Only today's entries are listed here; older ones are on the analytics and category pages.
  const todays = scoped.filter((r) => r.occurred_on === today);
  const spentToday = todays.reduce((sum, r) => (r.kind === "expense" ? sum + r.amount : sum), 0);
  // What today can still take from the month's budget. The budget is for everything, so the
  // figure is left out while one wallet is picked.
  const safe = budget && !month && wallet === "all" ? safeSpend(budget, expense, spentToday, today) : null;
  const todaysTransfers =
    filter === "all" && !q
      ? transfers.filter((x) => x.occurred_on === today && (wallet === "all" || x.from === wallet || x.to === wallet))
      : [];
  const list = todays.filter((r) => (filter === "all" || r.kind === filter) && matchesQuery(r, q, catalog, lang));

  // Today's list by category, biggest first; income and expense never share a group.
  const groups = new Map<string, { key: string; name: string; kind: TxRow["kind"]; rows: TxRow[]; total: number }>();
  for (const r of list) {
    const key = `${r.kind}:${catName(r)}`;
    const g = groups.get(key) ?? { key, name: catName(r), kind: r.kind, rows: [], total: 0 };
    g.rows.push(r);
    g.total += r.amount;
    groups.set(key, g);
  }
  const byCat = [...groups.values()].sort((a, b) => b.total - a.total);
  for (const g of byCat) g.rows.sort((a, b) => b.amount - a.amount);
  /** What an entry is called in the list: its note, else its type, else its category. */
  const entryTitle = (r: TxRow, category: string) => r.note || catalog.subName(catName(r), r.sub, lang) || category;
  // The biggest category opens first, until one is opened or closed by hand.
  const openGroup = openKey === undefined ? byCat[0]?.key : openKey;

  function askDeleteTransfer(x: TransferRow) {
    confirm({
      title: t("ট্রান্সফার মুছবেন?", "Delete this transfer?"),
      message: x.fee
        ? t("ট্রান্সফার আর তার চার্জ দুটোই মুছে যাবে।", "The transfer and its charge will both be deleted.")
        : t("আপনি কি নিশ্চিতভাবে এটি মুছতে চান?", "Are you sure you want to delete this?"),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => {
        // One still waiting to be sent: taken off this phone, with a moment to take it back.
        const waiting = readQueue().find((q) => q.kind === "transfer" && q.id === x.id);
        if (waiting) {
          dequeue(waiting.id);
          haptic("delete");
          return toast(t("ট্রান্সফার মুছে ফেলা হয়েছে", "Transfer deleted"), { label: t("ফেরান", "Undo"), run: () => restoreQueued(waiting) });
        }
        // Gone from the screen at once and deleted a moment later, or once back online, if nobody
        // changed it meanwhile.
        if (x.updated_at) {
          const online = navigator.onLine;
          void keepTransferDelete({ id: x.id, from: x.from, to: x.to, amount: x.amount, fee: x.fee, date: x.occurred_on }, x.updated_at, online);
          haptic("delete");
          return toast(online ? t("ট্রান্সফার মুছে ফেলা হয়েছে", "Transfer deleted") : t("নেট এলে মুছে যাবে", "Deleted when you're back online"));
        }
        const res = await deleteTransfer(x.id);
        toast(res.message);
      },
    });
  }

  const deleteEntry = useDeleteEntry();
  const askDelete = (r: TxRow) => deleteEntry(r);

  // Picking many entries at once, as Android's lists do: started from a row's menu, then a tap on
  // a row picks it or lets it go; the bar at the top says how many and what can be done with them.
  // Back, or the last one let go, ends it. Entries still waiting offline aren't on the server yet,
  // so they stay out of it (each has its own edit and delete).
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [moving, setMoving] = useState(false);
  useBackClose(() => setPicked(null), picked !== null && !moving);
  // Only what is still there counts: a refresh may have taken some away.
  const pickedRows = picked ? rows.filter((r) => picked.has(r.id)) : [];
  const pickedKind = pickedRows.length && pickedRows.every((r) => r.kind === pickedRows[0].kind) ? pickedRows[0].kind : null;
  function togglePick(id: string) {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next.size ? next : null);
  }
  function askDeletePicked() {
    const n = pickedRows.length;
    if (!n) return;
    confirm({
      title: t(`${bn(n)}টি হিসাব মুছে ফেলবেন?`, `Delete ${n} ${n === 1 ? "entry" : "entries"}?`),
      message: t("বাছাই করা সব হিসাব একসাথে মুছে যাবে। এটা আর ফেরানো যাবে না।", "All the selected entries will be deleted together. This can't be undone."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: () => {
        if (!navigator.onLine) return toast(t("একসাথে মুছতে নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "Deleting several at once needs a connection. Please try again when you're back online."));
        const ids = pickedRows.map((r) => r.id);
        const back = () => setBulk((b) => ({ ...b, gone: new Set([...b.gone].filter((id) => !ids.includes(id))) }));
        setBulk((b) => ({ ...b, gone: new Set([...b.gone, ...ids]) }));
        setPicked(null);
        haptic("delete");
        toast(t(`${bn(ids.length)}টি হিসাব মুছে ফেলা হয়েছে`, `${ids.length} ${ids.length === 1 ? "entry" : "entries"} deleted`));
        void deleteEntries(ids)
          .then((res) => {
            if (res.ok) return;
            back();
            haptic("error");
            toast(res.message);
          })
          .catch(() => {
            back();
            haptic("error");
            toast(t("নেট সংযোগ নেই, মোছা হয়নি। আবার চেষ্টা করুন।", "No connection, nothing was deleted. Please try again."));
          });
      },
    });
  }
  function movePicked(category: string, sub: string | null) {
    setMoving(false);
    if (!navigator.onLine) return toast(t("খাত বদলাতে নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "Moving needs a connection. Please try again when you're back online."));
    const from = new Map(pickedRows.map((r) => [r.id, r.category?.name ?? null]));
    const ids = [...from.keys()];
    const back = () =>
      setBulk((b) => {
        const moved = new Map(b.moved);
        ids.forEach((id) => moved.delete(id));
        return { ...b, moved };
      });
    setBulk((b) => {
      const moved = new Map(b.moved);
      for (const [id, was] of from) moved.set(id, { from: was, category, sub });
      return { ...b, moved };
    });
    setPicked(null);
    haptic("success");
    toast(t(`${bn(ids.length)}টি হিসাব "${category}"-এ সরানো হলো`, `${ids.length} moved to "${category}"`));
    void moveEntries(ids, category, sub)
      .then((res) => {
        if (res.ok) return;
        back();
        haptic("error");
        toast(res.message);
      })
      .catch(() => {
        back();
        haptic("error");
        toast(t("নেট সংযোগ নেই, হয়নি। আবার চেষ্টা করুন।", "No connection, nothing changed. Please try again."));
      });
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-3.5">
      {/* While entries are being picked: a bar that stays at the top of the screen, right under the
          header. It takes no room of its own (h-0), so nothing below moves as it comes and goes. */}
      {picked && (
        <div className="sticky top-0 z-30 mb-0 h-0">
          <div
            role="toolbar"
            aria-label={t("বাছাই করা হিসাব", "Selected entries")}
            className="absolute -inset-x-4 top-0 flex animate-pop items-center gap-1 bg-emerald-700 py-1.5 pl-1.5 pr-2 text-white shadow-lg shadow-emerald-900/20"
          >
            <button
              type="button"
              onClick={() => setPicked(null)}
              aria-label={t("বাছাই বাতিল", "Cancel selection")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
            <p aria-live="polite" className="min-w-0 flex-1 truncate text-sm font-bold">
              {t(`${bn(pickedRows.length)}টি বাছাই করা`, `${pickedRows.length} selected`)}
            </p>
            {/* One kind at a time: an income entry has no place in an expense category. */}
            <button
              type="button"
              disabled={!pickedKind}
              onClick={() => setMoving(true)}
              title={pickedKind ? undefined : t("আয় আর খরচ একসাথে এক খাতে নেওয়া যায় না", "Income and expenses can't go to one category together")}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition hover:bg-white/15 disabled:opacity-45"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
              {t("খাত বদল", "Category")}
            </button>
            <button
              type="button"
              disabled={!pickedRows.length}
              onClick={askDeletePicked}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition hover:bg-white/15 disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("মুছুন", "Delete")}
            </button>
          </div>
        </div>
      )}
      {moving && pickedKind && <CategoryPicker kind={pickedKind} category="" sub={null} onClose={() => setMoving(false)} onDone={movePicked} />}
      {/* Balance: the balance behind its tap-to-see pill, then what went out today and this month.
          Income is left off this screen, so a glance at the phone doesn't give it away; it is on
          the analytics page. Coloured as the profile card on the account page (the same gradient, shadow
          and dots); white and see-through white inside, which the dark theme leaves as they are, so the
          card looks the same in both. */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-4 text-white shadow-lg shadow-emerald-700/20">
        <div className="hero-pattern pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">{t("মোট ব্যালেন্স", "Total balance")}</span>
          <button
            type="button"
            onClick={() => setToggled(!hidden)}
            aria-label={hidden ? t("খরচ, ওয়ালেট আর হিসাবের অঙ্ক দেখুন", "Show spending, wallet and entry amounts") : t("খরচ, ওয়ালেট আর হিসাবের অঙ্ক লুকান", "Hide spending, wallet and entry amounts")}
            aria-pressed={hidden}
            className="rounded-xl bg-white/15 p-1.5 text-white transition hover:bg-white/25"
          >
            {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <h2 className="m-0">
            {/* The ৳ coin rolls to the far end and the balance comes out behind it; it rolls back to
                hide it. The pill keeps one width so the coin always ends at its edge. */}
            <button
              type="button"
              onClick={tapMain}
              aria-pressed={mainShown}
              aria-label={mainShown ? t(`ব্যালেন্স ${mainValue}, লুকাতে চাপুন`, `Balance ${mainValue}, tap to hide`) : t("ব্যালেন্স দেখতে চাপুন", "Tap to see balance")}
              className="relative block h-10 w-62 overflow-hidden rounded-full bg-white/15 text-left text-white transition-transform active:scale-[0.98]"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 right-10 flex items-center overflow-hidden whitespace-nowrap pl-4 font-num font-extrabold tracking-tight transition-[clip-path] duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none ${
                  mainValue.length > 11 ? "text-lg" : "text-xl"
                }`}
                style={{ clipPath: mainShown ? "inset(0)" : "inset(0 100% 0 0)" }}
              >
                {mainValue}
              </span>
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-10 right-4 flex items-center whitespace-nowrap text-sm font-semibold transition-opacity duration-200 motion-reduce:transition-none ${mainShown ? "opacity-0" : "opacity-100"}`}
              >
                {t("ব্যালেন্স দেখতে চাপুন", "Tap to see balance")}
              </span>
              <span
                aria-hidden="true"
                className="absolute left-1 top-1 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#ffffff] text-base font-bold text-[#047857] transition-transform duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none"
                style={{ transform: mainShown ? "translateX(13rem) rotate(360deg)" : "none" }}
              >
                ৳
              </span>
            </button>
          </h2>
          {wallet !== "all" && (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white">{walletLabel(walletMeta(wallet), lang)}</span>
          )}
        </div>
        {/* An older month has no "today": its one figure takes the row. */}
        <div className={`mt-3 grid gap-2 border-t border-white/15 pt-2 ${month ? "grid-cols-1" : "grid-cols-2"}`}>
          {!month && <SpentTile label={t("আজ খরচ", "Spent today")} value={shown(spentToday)} href={spentHref(today)} />}
          <SpentTile label={month ? t("মাসের খরচ", "Spent in the month") : t("এ মাসে খরচ", "Spent this month")} value={shown(expense)} href={spentHref()} />
        </div>
        {safe && (
          <Link
            href="/budget"
            className={`mt-2 flex min-h-11 items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold text-white ${safe.left > 0 ? "bg-white/15" : "bg-[#be123c]"}`}
          >
            <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              {safe.left > 0
                ? t(`আজ আরও ${shown(safe.left)} খরচ করা যায়`, `${shown(safe.left)} more can be spent today`)
                : safe.daily > 0
                  ? t(`আজকের সীমা ${shown(safe.daily)}, ${shown(-safe.left)} বেশি খরচ হয়েছে`, `Today's limit was ${shown(safe.daily)}: ${shown(-safe.left)} over`)
                  : t("এ মাসের বাজেট শেষ", "This month's budget is used up")}
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
          </Link>
        )}
      </section>

      {/* Quick actions */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white px-2 pb-1 pt-4">
        <div className="grid grid-cols-4 gap-y-3">
          {(moreActions ? actions : actions.slice(0, 4)).map((a) => {
            const icon = (
              <span className={`flex h-13 w-13 items-center justify-center rounded-full ${a.tone}`} aria-hidden="true">
                <a.icon className="h-6 w-6" />
              </span>
            );
            return "href" in a ? (
              <ServiceItem key={a.label} icon={icon} label={a.label} href={a.href} />
            ) : (
              <ServiceItem key={a.label} icon={icon} label={a.label} onClick={() => openEntry(a.entry)} />
            );
          })}
        </div>
        <FoldToggle open={moreActions} onToggle={() => setMoreActions((v) => !v)} />
      </section>

      {/* Wallets */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white px-2 pb-3 pt-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">{t("ওয়ালেট ও অ্যাকাউন্ট", "Wallets & accounts")}</h3>
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            {wallet !== "all" && (
              <button type="button" onClick={() => setWallet("all")} className="text-[11px] font-semibold text-emerald-600 hover:underline">
                {t("সব দেখুন", "Show all")}
              </button>
            )}
            {!month && tracked && (
              <Link href="/balance" className="text-[11px] font-semibold text-emerald-600 hover:underline">
                {t("গ্রাফ", "Graph")}
              </Link>
            )}
            {!month && (
              <button type="button" onClick={() => setCountOpen(true)} className="text-[11px] font-semibold text-emerald-600 hover:underline">
                {t("নগদ গুনুন", "Count cash")}
              </button>
            )}
            {!month && (
              <button type="button" onClick={() => setBalanceOpen(true)} className="text-[11px] font-semibold text-emerald-600 hover:underline">
                {tracked ? t("ব্যালেন্স ঠিক করুন", "Fix balances") : t("আসল ব্যালেন্স দিন", "Set real balances")}
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-y-3">
          {WALLETS.map((w) => (
            <ServiceItem
              key={w.id}
              icon={<WalletIcon id={w.id} size="round" />}
              label={walletLabel(w, lang)}
              value={walletValue(w.id)}
              active={wallet === w.id}
              onClick={() => setWallet(wallet === w.id ? "all" : w.id)}
            />
          ))}
        </div>
      </section>

      {/* Wallets under the amount the user wants to keep */}
      {low.length > 0 && (
        <button
          type="button"
          onClick={() => setBalanceOpen(true)}
          className="flex w-full items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-left transition hover:border-rose-300"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600" aria-hidden="true">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-rose-900">{t("ব্যালেন্স কমে গেছে", "Low balance")}</span>
            {low.map((l) => (
              <span key={l.wallet} className="block truncate text-[11px] text-rose-800">
                {walletLabel(walletMeta(l.wallet), lang)}: <span className="font-num font-bold">{shown(l.balance)}</span>{" "}
                {t(`(সীমা ${money(l.low)})`, `(limit ${money(l.low)})`)}
              </span>
            ))}
          </span>
          <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-rose-400" />
        </button>
      )}

      {/* The month just ended, in a few figures (a new month's first days only). Spending only:
          income, and what was left of it, stay off this screen. */}
      {lastMonth && (
        <Link href={`/dashboard?m=${lastMonth.month}`} className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700" aria-hidden="true">
            <CalendarCheck className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1 text-[11px] text-emerald-800">
            <span className="block text-xs font-bold text-emerald-900">{t(`${monthLabel(lastMonth.month, lang)} কেমন গেল`, `How ${monthLabel(lastMonth.month, lang)} went`)}</span>
            <span className="block">
              {t("খরচ", "Spent")} <span className="font-num font-bold">{money(lastMonth.expense)}</span>
            </span>
            {lastMonth.top && (
              <span className="block truncate">
                {t("সবচেয়ে বেশি", "Most on")}: {nameIn(lastMonth.top.category, lang)} <span className="font-num font-bold">{money(lastMonth.top.amount)}</span>
              </span>
            )}
            {lastMonth.expenseBefore > 0 && lastMonth.expense !== lastMonth.expenseBefore && (
              <span className="block">
                {lastMonth.expense > lastMonth.expenseBefore
                  ? t(`আগের মাসের চেয়ে ${money(lastMonth.expense - lastMonth.expenseBefore)} বেশি খরচ`, `${money(lastMonth.expense - lastMonth.expenseBefore)} more spent than the month before`)
                  : t(`আগের মাসের চেয়ে ${money(lastMonth.expenseBefore - lastMonth.expense)} কম খরচ`, `${money(lastMonth.expenseBefore - lastMonth.expense)} less spent than the month before`)}
              </span>
            )}
          </span>
          <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-emerald-500" />
        </Link>
      )}

      {/* A trip on: new expenses get its tag (/trip) */}
      {!month && trip && (
        <Link href="/trip" className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5">
          <Luggage className="h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-sky-800">{t(`ট্রিপ চলছে: ${trip.name}`, `Trip on: ${trip.name}`)}</span>
            <span className="block truncate text-[11px] text-slate-600">{t(`নতুন খরচে #${trip.tag} বসছে`, `New expenses get #${trip.tag}`)}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-sky-700" />
        </Link>
      )}

      {/* No name yet (sign-up doesn't ask): asked here once, put away for good with its cross */}
      {named === false && <NameCard />}

      <InsightCard insight={insight} />

      {/* The year's story, from 15 December to 15 January (/review) */}
      {!month && <YearStoryCard />}

      {/* Days without spending in a row: a nudge to keep it going (/challenges) */}
      {noSpendRun !== null && noSpendRun >= 2 && (
        <Link href="/challenges" className="flex items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-3.5 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600" aria-hidden="true">
            <Flame className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1 text-xs font-bold text-orange-900">
            {t(`টানা ${bn(noSpendRun, lang)} দিন খরচ ছাড়া!`, `${noSpendRun} days in a row without spending!`)}
            <span className="block text-[11px] font-normal text-orange-800">{t("আজও ধরে রাখুন", "Keep it going today")}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-orange-400" />
        </Link>
      )}

      {/* Categories spent far more than usual this week */}
      {unusual.length > 0 && (
        <Link
          href="/dashboard"
          className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-3.5 transition hover:border-orange-300"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600" aria-hidden="true">
            <Flame className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-orange-900">{t("এই সপ্তাহে স্বাভাবিকের চেয়ে বেশি খরচ", "Spending more than usual this week")}</span>
            {unusual.map((u) => (
              <span key={u.category} className="block truncate text-[11px] text-orange-800">
                {nameIn(u.category, lang)}: <span className="font-num font-bold">{shown(u.week)}</span>{" "}
                {t(`(সাধারণত ${money(u.usual)}, ${bn(Math.round((u.week / u.usual) * 10) / 10)} গুণ)`, `(usually ${money(u.usual)}, ${Math.round((u.week / u.usual) * 10) / 10}×)`)}
              </span>
            ))}
          </span>
          <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-orange-400" />
        </Link>
      )}

      {/* Pay-back reminders */}
      {reminders.length > 0 && (
        <Link
          href="/dues"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 transition hover:border-amber-300"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700" aria-hidden="true">
            <AlarmClock className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-amber-900">{t("ফেরতের সময় হয়েছে", "Pay-back reminders")}</span>
            {reminders.slice(0, 3).map((r) => (
              <span key={r.id} className="block truncate text-[11px] text-amber-800">
                {r.person} · <span className="font-num font-bold">{money(r.amount)}</span> ·{" "}
                {r.state === "overdue"
                  ? t("তারিখ পার হয়েছে", "overdue")
                  : r.state === "today"
                    ? t("আজ", "today")
                    : t("শীঘ্রই", "soon")}{" "}
                ({r.direction === "lent" ? t("পাবো", "to receive") : t("দেবো", "to pay")})
              </span>
            ))}
            {reminders.length > 3 && (
              <span className="block text-[11px] font-semibold text-amber-700">{t(`আরও ${bn(reminders.length - 3)}টি`, `${reminders.length - 3} more`)}</span>
            )}
          </span>
          <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-amber-500" />
        </Link>
      )}

      {/* Dues */}
      <Link
        href="/dues"
        className="card-shadow flex items-center gap-3 rounded-2xl border border-slate-900/6 bg-white p-3.5 transition hover:border-emerald-300"
      >
        <div className="grid flex-1 grid-cols-2 gap-3">
          <div>
            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
              <ArrowDownCircle className="h-3.5 w-3.5" /> {t("পাবো", "To receive")}
            </span>
            <span className="font-num block text-sm font-extrabold text-emerald-800">{money(dues.toReceive)}</span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-[11px] font-bold text-rose-700">
              <ArrowUpCircle className="h-3.5 w-3.5" /> {t("দেবো", "To pay")}
            </span>
            <span className="font-num block text-sm font-extrabold text-rose-800">{money(dues.toPay)}</span>
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-slate-500">
          {t("বাকি/পাওনা", "Dues")}
          {dues.people > 0 ? t(` (${dues.people} জন)`, ` (${dues.people} ${dues.people === 1 ? "person" : "people"})`) : ""}
          <ChevronRight className="h-4 w-4" />
        </span>
      </Link>

      {/* Spending by category */}
      <section className="card-shadow rounded-3xl border border-slate-900/6 bg-white px-2 pb-1 pt-3.5">
        <div className="mb-3 flex items-center justify-between px-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">{t("খাত অনুযায়ী খরচ", "Spending by category")}</h3>
          <Link href={catHref()} className="flex items-center text-[11px] font-semibold text-emerald-600 hover:underline">
            {t("বিস্তারিত", "Details")} <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-4 gap-y-3">
          {(moreCats ? cats : cats.slice(0, CATS_FOLDED)).map((s) => (
            <ServiceItem
              key={s.name}
              icon={<CatIcon name={s.name} size="round" />}
              label={nameIn(s.name, lang)}
              value={s.total > 0 ? shown(s.total) : "—"}
              dim={s.total === 0}
              href={catHref(s.name)}
            />
          ))}
        </div>
        {cats.length > CATS_FOLDED && <FoldToggle open={moreCats} onToggle={() => setMoreCats((v) => !v)} />}
      </section>

      {/* Transactions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {t("আজকের লেনদেন", "Today's transactions")}
            <span className="font-num ml-1.5 text-xs font-semibold text-slate-400">{shortDate(today, lang)}</span>
          </h3>
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-0.5" role="group" aria-label={t("ধরন", "Type")}>
            {FILTERS(t).map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  filter === f.key ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative flex gap-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("নোট বা খাত খুঁজুন", "Search notes or categories")}
            placeholder={t("নোট বা খাত খুঁজুন (যেমন: বাজার, বিকাশ)...", "Search notes or categories (e.g. groceries, bKash)...")}
            className="w-full rounded-xl border border-slate-200/90 bg-white py-2 pl-9 pr-3 text-xs transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
          <Link
            href={q ? `/search?q=${encodeURIComponent(query.trim())}` : "/search"}
            className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200/90 bg-white px-2.5 text-[11px] font-bold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t("সব হিসাব", "All entries")}
          </Link>
        </div>

        {todaysTransfers.length > 0 && (
          <ul className="card-shadow divide-y divide-slate-100 rounded-3xl border border-slate-900/6 bg-white">
            {todaysTransfers.map((x) => (
              <li key={x.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600" aria-hidden="true">
                  <ArrowLeftRight className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-[13px] font-bold text-slate-900">
                    {walletLabel(walletMeta(x.from), lang)}
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-label={t("থেকে", "to")} />
                    {walletLabel(walletMeta(x.to), lang)}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {x.note || t("ট্রান্সফার", "Transfer")}
                    {x.fee > 0 && ` · ${t("চার্জ", "charge")} ${shown(x.fee)}`}
                  </p>
                </div>
                <span className="font-num shrink-0 text-[13px] font-bold text-sky-700">{shown(x.amount)}</span>
                <button
                  type="button"
                  onClick={() => askDeleteTransfer(x)}
                  aria-label={t("ট্রান্সফার মুছুন", "Delete transfer")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {list.length === 0 && todaysTransfers.length > 0 ? null : list.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/70 bg-white p-8 text-center">
            <Receipt className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-xs font-bold text-slate-700">
              {todays.length === 0 ? t("আজ এখনো কোনো হিসাব নেই", "Nothing recorded today yet") : t("কোনো লেনদেন পাওয়া যায়নি", "No transactions found")}
            </p>
            {q ? (
              <Link
                href={`/search?q=${encodeURIComponent(query.trim())}`}
                className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:underline"
              >
                {t("আগের সব হিসাবে খুঁজুন", "Search all past entries")} <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <p className="mt-0.5 text-[11px] text-slate-400">{t("নিচের + বাটনে ট্যাপ করে নতুন হিসাব যোগ করুন", "Tap the + button below to add an entry")}</p>
            )}
          </div>
        ) : (
          <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white">
            {byCat.map((g, gi) => {
              const isOpen = g.key === openGroup;
              const label = nameIn(g.name, lang);
              const income = g.kind === "income";
              const color = catalog.colorFor(g.name);
              // The category's colour, fading into the card for each smaller entry (white, or dark).
              const shade = (i: number) => `color-mix(in srgb, ${color} ${[100, 70, 50, 35][Math.min(i, 3)]}%, var(--card))`;
              const pickedIn = picked ? g.rows.filter((r) => picked.has(r.id)).length : 0;
              return (
                <div
                  key={g.key}
                  className={`first:rounded-t-3xl last:rounded-b-3xl ${gi ? "border-t border-slate-100" : ""} ${isOpen ? "bg-slate-50/70" : ""}`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenKey(isOpen ? null : g.key)}
                    className="flex w-full flex-col gap-2 px-3.5 py-3 text-left"
                  >
                    <span className="flex w-full items-center gap-3">
                      <CatIcon name={g.name} size="lg" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                          {label}
                          {/* How many of this category's are picked, so they aren't lost sight of when it is closed. */}
                          {pickedIn > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-px text-[10px] font-bold text-white">
                              <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                              <span className="sr-only">{t("বাছাই করা: ", "Selected: ")}</span>
                              {bn(pickedIn, lang)}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {t(`${bn(g.rows.length)}টি`, `${g.rows.length}`)} · {g.rows.map((r) => entryTitle(r, label)).join(", ")}
                        </span>
                      </span>
                      <span className={`font-num shrink-0 text-sm font-extrabold ${income ? "text-emerald-600" : "text-rose-600"}`}>
                        {income ? "+" : "-"}
                        {shownAs(g.kind, g.total)}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                    </span>
                    {g.rows.length > 1 && (
                      <span className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                        {g.rows.map((r, i) => (
                          <span key={r.id} style={{ flex: r.amount, background: shade(i) }} />
                        ))}
                      </span>
                    )}
                  </button>

                  {isOpen && (
                    <ul className="pb-1.5 pl-15 pr-1.5">
                      {g.rows.map((r, i) => {
                        const w = walletMeta(r.wallet);
                        const sub = catalog.subName(g.name, r.sub, lang);
                        const title = entryTitle(r, label);
                        const queued = waiting.get(r.id)?.item;
                        const entry = {
                          id: r.id,
                          kind: r.kind,
                          amount: r.amount,
                          category: g.name,
                          sub: r.sub,
                          wallet: r.wallet,
                          date: r.occurred_on,
                          note: r.note ?? "",
                          shop: r.shop,
                          updated: r.updated_at,
                        };
                        const edit = () => (queued ? editQueued(queued) : openEntry(r.kind, entry));
                        // A waiting change to a saved entry: deleting deletes the entry itself.
                        const remove = () => (queued && !(queued.kind === "entry" && queued.input.id) ? dropWaiting(queued) : askDelete(r));
                        if (picked) {
                          const on = picked.has(r.id);
                          // A tap picks the row or lets it go; no swipe, no menu, until picking ends.
                          return (
                            <li key={r.id} className="border-t border-slate-100">
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={on}
                                disabled={!!queued}
                                onClick={() => togglePick(r.id)}
                                className={`flex w-full items-center gap-2 rounded-lg pr-2 text-left transition disabled:opacity-45 ${on ? "bg-emerald-50" : ""}`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`-ml-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                                    on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300"
                                  }`}
                                >
                                  {on && <Check className="h-3 w-3" strokeWidth={3.5} />}
                                </span>
                                <span className="min-w-0 flex-1 py-2">
                                  <span className="block truncate text-[13px] font-semibold text-slate-900">{title}</span>
                                  <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                                    <span className={`shrink-0 rounded-md px-1.5 py-px text-[10px] font-semibold ${w.badge}`}>{walletLabel(w, lang)}</span>
                                    {queued && <WaitingBadge item={queued} />}
                                    {r.note && sub && <span className="truncate">{sub}</span>}
                                  </span>
                                </span>
                                <span className="font-num shrink-0 py-3.5 text-[13px] font-bold text-slate-900">{shownAs(r.kind, r.amount)}</span>
                              </button>
                            </li>
                          );
                        }
                        return (
                          <li key={r.id} className="relative border-t border-slate-100">
                            {/* Pushed right to edit, left to delete (still asked first); the ⋮ menu does both
                                too, and opens on press and hold as well. */}
                            <SwipeRow className="flex items-center gap-2" onEdit={edit} onDelete={remove} onLongPress={() => setMenuFor(r.id)}>
                              <span className="h-2 w-2 shrink-0 rounded-xs" style={{ background: shade(i) }} aria-hidden="true" />
                              <div className="min-w-0 flex-1 py-2">
                                <p className="truncate text-[13px] font-semibold text-slate-900">{title}</p>
                                <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                                  <span className={`shrink-0 rounded-md px-1.5 py-px text-[10px] font-semibold ${w.badge}`}>{walletLabel(w, lang)}</span>
                                  {queued && <WaitingBadge item={queued} />}
                                  {r.note && sub && <span className="truncate">{sub}</span>}
                                </p>
                              </div>
                              <span className="font-num shrink-0 text-[13px] font-bold text-slate-900">{shownAs(r.kind, r.amount)}</span>
                              <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={menuFor === r.id}
                                aria-label={t(`${title}: এডিট বা মুছুন`, `${title}: edit or delete`)}
                                onClick={() => setMenuFor(menuFor === r.id ? null : r.id)}
                                className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </SwipeRow>
                            {menuFor === r.id && (
                              <>
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  aria-label={t("বন্ধ করুন", "Close")}
                                  onClick={() => setMenuFor(null)}
                                  className="fixed inset-0 z-20 cursor-default"
                                />
                                <div
                                  role="menu"
                                  onKeyDown={(e) => {
                                    if (e.key !== "Escape") return;
                                    e.preventDefault();
                                    setMenuFor(null);
                                  }}
                                  className="absolute right-1 top-full z-30 -mt-1 w-40 animate-pop overflow-hidden rounded-2xl border border-slate-100 bg-white py-1 shadow-xl"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    autoFocus
                                    onClick={() => {
                                      setMenuFor(null);
                                      edit();
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    <Pencil className="h-4 w-4 text-slate-500" />
                                    {t("এডিট", "Edit")}
                                  </button>
                                  {/* The same thing again, dated today (the same bus fare, the same bazar). */}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuFor(null);
                                      copyEntry(entry);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    <CopyPlus className="h-4 w-4 text-slate-500" />
                                    {t("আবার যোগ করুন", "Add again")}
                                  </button>
                                  {/* Something bought with a warranty: kept in the warranty book, filled in from this. */}
                                  {r.kind === "expense" && (
                                    <Link
                                      role="menuitem"
                                      href={`/warranty?${new URLSearchParams({ name: title.slice(0, 60), on: r.occurred_on, amount: String(r.amount), tx: r.id })}`}
                                      onClick={() => setMenuFor(null)}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                    >
                                      <ShieldCheck className="h-4 w-4 text-slate-500" />
                                      {t("ওয়ারেন্টি রাখুন", "Keep warranty")}
                                    </Link>
                                  )}
                                  {/* A bill shared with others: split it, this expense becoming the user's part (once saved). */}
                                  {r.kind === "expense" && !queued && (
                                    <Link
                                      role="menuitem"
                                      href={`/split?tx=${r.id}`}
                                      onClick={() => setMenuFor(null)}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                    >
                                      <Split className="h-4 w-4 text-slate-500" />
                                      {t("ভাগ করুন", "Split it")}
                                    </Link>
                                  )}
                                  {/* Starts picking many, with this one picked (not one still waiting offline). */}
                                  {!queued && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setMenuFor(null);
                                        haptic("tap");
                                        setPicked(new Set([r.id]));
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                                    >
                                      <ListChecks className="h-4 w-4 text-slate-500" />
                                      {t("বাছাই করুন", "Select")}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setMenuFor(null);
                                      remove();
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    {t("মুছুন", "Delete")}
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Floating "নতুন হিসাব"; sticky so it stays above the bottom nav while scrolling. Scrolled
          away from the top, either way, it folds to a round "+", so its label doesn't cover the
          cards; back at the top it shows the label again. */}
      <NewEntryButton hidden={!!picked} onOpen={openEntry} />

      {balanceOpen && <WalletBalanceSheet totals={totals} lows={lows} onClose={() => setBalanceOpen(false)} />}
      {countOpen && <CashCountSheet app={totals.cash} low={lows.cash} onClose={() => setCountOpen(false)} />}
    </div>
  );
}

/**
 * The floating "নতুন হিসাব". A screen of its own for its folding, so scrolling (this screen, or
 * another while Home is kept hidden) redraws this button only and not the whole of Home.
 */
function NewEntryButton({ hidden, onOpen }: { hidden: boolean; onOpen: () => void }) {
  const t = useT();
  const small = useScrollShrink();
  return (
    <div className={`pointer-events-none sticky bottom-4 z-10 flex justify-end ${hidden ? "invisible" : ""}`}>
      <button
        type="button"
        onClick={() => onOpen()}
        aria-label={t("নতুন হিসাব", "New entry")}
        className={`pointer-events-auto inline-flex h-12 items-center rounded-2xl bg-emerald-600 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition-all duration-200 ease-out hover:bg-emerald-700 active:scale-95 ${
          small ? "px-3.5" : "gap-1.5 px-4"
        }`}
      >
        <Plus className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <span
          aria-hidden="true"
          className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out ${small ? "max-w-0 opacity-0" : "max-w-32 opacity-100"}`}
        >
          {t("নতুন হিসাব", "New entry")}
        </span>
      </button>
    </div>
  );
}

/** One cell of a service grid: a round icon with its label (and value) under it. */
function ServiceItem({
  icon,
  label,
  value,
  href,
  onClick,
  active = false,
  dim = false,
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  dim?: boolean;
}) {
  const cls = `group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 text-center transition ${dim ? "opacity-55 hover:opacity-100" : ""}`;
  const body = (
    <>
      <span
        className={`rounded-full p-0.5 ring-2 transition group-hover:scale-105 group-active:scale-95 ${
          active ? "ring-emerald-500" : "ring-transparent"
        }`}
      >
        {icon}
      </span>
      <span className={`line-clamp-2 text-[11px] font-semibold leading-tight ${active ? "text-emerald-700" : "text-slate-700"}`}>{label}</span>
      {value && <span className="font-num -mt-1 w-full truncate text-[10px] font-bold text-slate-500">{value}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} aria-pressed={active || undefined} className={cls}>
      {body}
    </button>
  );
}

/** "আরও দেখুন ⌄" / "বন্ধ করুন ⌃" under a service grid. */
function FoldToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <div className="mt-1 flex justify-center">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-1 rounded-t-2xl px-4 py-1.5 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-50"
      >
        {open ? t("বন্ধ করুন", "Show less") : t("আরও দেখুন", "Show more")}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
    </div>
  );
}

function SpentTile({ label, value, href }: { label: string; value: string; href: string }) {
  // Longer amounts step down in size, so the whole number still fits the tile.
  const size = value.length > 13 ? "text-[13px]" : value.length > 10 ? "text-[15px]" : "text-lg";
  return (
    <Link href={href} className="flex min-h-12 min-w-0 items-center gap-2.5 rounded-2xl px-1 py-1 transition hover:bg-white/10 active:scale-[0.98]">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white" aria-hidden="true">
        <ArrowUpRight className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-0.5 text-[11px] leading-tight text-white">
          {label}
          <ChevronRight className="h-3 w-3 shrink-0 text-white/70" aria-hidden="true" />
        </span>
        <span className={`font-num block truncate font-extrabold leading-tight text-white ${size}`}>{value}</span>
      </span>
    </Link>
  );
}

/** The screen, drawn at once from what it showed last time and then fresh (lib/remembered-screens). */
export default function HomeClient({ data }: { data: Promise<import("react").ComponentProps<typeof HomeView>> }) {
  return <KeptScreen screen="home" data={data} view={homeView} />;
}
const homeView = (props: import("react").ComponentProps<typeof HomeView>, kept: boolean) => <HomeShown key={props.month ?? "now"} props={props} kept={kept} />;

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function HomeShown({ props, kept }: { props: import("react").ComponentProps<typeof HomeView>; kept: boolean }) {
  // The trip on, as the server has it: this phone marks new expenses with its tag (lib/running-trip).
  useEffect(() => {
    if (!kept && props.trip !== undefined) keepRunning(props.trip);
  }, [kept, props.trip]);
  return useWaitingView(props, applyHome, HomeView);
}
