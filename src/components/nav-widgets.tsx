"use client";

import {
  CalendarDays,
  CalendarRange,
  CircleMinus,
  CirclePlus,
  CreditCard,
  HandCoins,
  HeartHandshake,
  Home,
  LayoutGrid,
  MessageCircle,
  Mic,
  NotebookPen,
  PartyPopper,
  PieChart,
  PiggyBank,
  Repeat,
  Search,
  Split,
  Target,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { T } from "@/lib/i18n";
import type { NavWidget } from "@/lib/nav-layout";

export interface NavWidgetInfo {
  label: string;
  /** Read aloud instead of the short label, where the short label says too little. */
  aria?: string;
  icon: LucideIcon;
  /** A screen; the add buttons have none and open the entry form instead. */
  href?: string;
  add?: "expense" | "income";
  /** Screens reached from this one, which keep it lit when no button of their own is on the bar. */
  also?: string[];
}

/** Every button the bar can hold. One entry per id in NAV_WIDGETS. */
export function navWidgets(t: T): Record<NavWidget, NavWidgetInfo> {
  return {
    home: {
      label: t("হোম", "Home"),
      icon: Home,
      href: "/",
      also: ["/dues", "/categories", "/recurring", "/search", "/goals", "/worth", "/bills", "/notes", "/zakat", "/balance", "/emi", "/split", "/prices", "/deposits", "/challenges", "/shopping", "/tax", "/remittance", "/family", "/warranty", "/wishlist", "/power", "/trip", "/shops", "/habits", "/business"],
    },
    dashboard: { label: t("বিশ্লেষণ", "Analytics"), icon: PieChart, href: "/dashboard", also: ["/calendar", "/year", "/review"] },
    budget: { label: t("বাজেট", "Budget"), icon: Target, href: "/budget", also: ["/events"] },
    account: { label: t("অ্যাকাউন্ট", "Account"), icon: UserRound, href: "/account", also: ["/import"] },
    chat: {
      label: t("AI চ্যাট", "AI chat"),
      aria: t("AI চ্যাট: লিখে বা বলে হিসাব রাখুন", "AI chat: track by typing or voice"),
      icon: MessageCircle,
      href: "/chat",
      also: ["/voice"],
    },
    voice: { label: t("ভয়েস", "Voice"), aria: t("বলে হিসাব রাখুন", "Track by voice"), icon: Mic, href: "/voice" },
    "add-expense": { label: t("খরচ যোগ", "Add expense"), icon: CircleMinus, add: "expense" },
    "add-income": { label: t("আয় যোগ", "Add income"), icon: CirclePlus, add: "income" },
    balance: { label: t("ব্যালেন্স", "Balance"), icon: Wallet, href: "/balance" },
    dues: { label: t("ধার", "Dues"), icon: HandCoins, href: "/dues" },
    calendar: { label: t("ক্যালেন্ডার", "Calendar"), icon: CalendarDays, href: "/calendar" },
    year: { label: t("বছর", "Year"), icon: CalendarRange, href: "/year" },
    goals: { label: t("লক্ষ্য", "Goals"), icon: PiggyBank, href: "/goals" },
    search: { label: t("খুঁজুন", "Search"), icon: Search, href: "/search" },
    notes: { label: t("নোট", "Notes"), icon: NotebookPen, href: "/notes" },
    emi: { label: t("কিস্তি", "EMI"), icon: CreditCard, href: "/emi" },
    split: { label: t("ভাগ", "Split"), icon: Split, href: "/split" },
    recurring: { label: t("নিয়মিত", "Recurring"), icon: Repeat, href: "/recurring" },
    categories: { label: t("ক্যাটাগরি", "Categories"), icon: LayoutGrid, href: "/categories" },
    events: { label: t("উৎসব", "Events"), icon: PartyPopper, href: "/events" },
    zakat: { label: t("যাকাত", "Zakat"), icon: HeartHandshake, href: "/zakat" },
  };
}

const under = (pathname: string, p: string) => pathname === p || (p !== "/" && pathname.startsWith(`${p}/`));

/**
 * Which of the bar's buttons is lit: a button for this very screen first, otherwise the one this
 * screen is reached from (Home for dues, when dues has no button of its own).
 */
export function activeSlot(slots: readonly NavWidget[], all: Record<NavWidget, NavWidgetInfo>, pathname: string): number {
  const own = slots.findIndex((id) => all[id].href && under(pathname, all[id].href!));
  if (own >= 0) return own;
  return slots.findIndex((id) => all[id].also?.some((p) => under(pathname, p)));
}
