"use client";

import { useHoldUpdate } from "@/lib/update-hold";
import { tagForTrip } from "@/lib/running-trip";
import { Wave } from "@/components/AiScreen";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { nameIn } from "@/lib/categories";
import { bn, taka } from "@/lib/format";
import { quantityLine } from "@/lib/prices";
import type { Lang, T } from "@/lib/i18n";
import { shrinkPhoto } from "@/lib/image";
import type { ParsedEntry } from "@/lib/parse";
import type { HistoryMsg } from "@/lib/queries";
import { takePendingMessage } from "@/lib/speech";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { useIsOffline } from "@/lib/use-offline";
import { useSpeech } from "@/lib/useSpeech";
import { walletLabel, walletMeta } from "@/lib/wallets";
import {
  ArrowUp,
  AudioLines,
  CalendarClock,
  CalendarDays,
  Camera,
  Check,
  EllipsisVertical,
  FileUp,
  HandCoins,
  Images,
  Keyboard,
  Languages,
  LayoutGrid,
  Mic,
  PenLine,
  PieChart,
  Plus,
  Search,
  Split,
  SquarePen,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { setLanguage } from "../account/actions";
import { cancelChatMessage, clearChatHistory } from "../chat-actions";
import { haptic } from "@/lib/haptic";
import { isPayback } from "@/lib/entry-types";

export interface ChatContext {
  income: number;
  expense: number;
  /** Spent today (Dhaka date). */
  todayExpense: number;
  toReceive: number;
  toPay: number;
}

type Msg =
  | {
      id: number;
      kind: "user";
      text: string;
      at: number | null;
      voice?: boolean;
    }
  | {
      id: number;
      kind: "bot";
      text: string;
      at: number | null;
      /** Messages to send with one tap, offered while this is the last thing said. */
      suggestions?: string[];
    }
  | {
      id: number;
      kind: "entries";
      entries: ParsedEntry[];
      rawText: string;
      source: "text" | "voice";
      dbId: string | null; // chat_messages row, so status survives a reload
      status: "pending" | "saving" | "saved" | "cancelled" | "error";
      /** Set aside for a corrected card further down. */
      replaced?: boolean;
      at: number | null;
    };

function welcome(t: T): Msg {
  return {
    id: 0,
    kind: "bot",
    at: null,
    text: t(
      `আজকের হিসাব লিখুন বা মাইকে বলুন, আমি ক্যাটাগরি অনুযায়ী সাজিয়ে দেব। যেমন: “বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা”। জিজ্ঞেসও করতে পারেন: “আজ কত খরচ হলো?”`,
      `Type or say today's spending and I'll sort it into categories. For example: "Groceries 500, rickshaw 60". You can ask too: "How much did I spend today?"`,
    ),
  };
}

function fromHistory(h: HistoryMsg, id: number): Msg {
  const at = Date.parse(h.at);
  const time = Number.isNaN(at) ? null : at;
  if (h.kind === "entries") {
    return {
      id,
      kind: "entries",
      entries: h.entries ?? [],
      rawText: h.rawText ?? "",
      source: h.source,
      dbId: h.id,
      status: h.status ?? "pending",
      at: time,
    };
  }
  return { id, kind: h.kind, text: h.text ?? "", at: time };
}

const QUICK = (t: T) => [
  t("রিকশা ভাড়া ৬০ টাকা", "Rickshaw fare 60"),
  // A question too, so people find out they can ask.
  t("এই মাসে কত খরচ হলো?", "How much have I spent this month?"),
  t("বাজারে ৫০০ টাকা খরচ করলাম", "Spent 500 on groceries"),
  t("বেতন পেলাম ৪২০০০ টাকা", "Got my salary, 42000"),
];

const bnDigits = (s: string) =>
  s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

// Times are formatted by hand in Dhaka time so the server render and the browser agree.
const dhakaParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(ms: number) {
  const p = Object.fromEntries(
    dhakaParts.formatToParts(ms).map((x) => [x.type, x.value]),
  );
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    hour: Number(p.hour),
    minute: p.minute,
  };
}

function timeLabel(ms: number, lang: Lang) {
  const { hour, minute } = parts(ms);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  if (lang === "en") return `${h12}:${minute} ${hour < 12 ? "am" : "pm"}`;
  const period =
    hour < 4
      ? "রাত"
      : hour < 6
        ? "ভোর"
        : hour < 12
          ? "সকাল"
          : hour < 15
            ? "দুপুর"
            : hour < 18
              ? "বিকাল"
              : hour < 20
                ? "সন্ধ্যা"
                : "রাত";
  return `${period} ${bnDigits(`${h12}:${minute}`)}`;
}

const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
];

function dayLabel(day: string, now: number, lang: Lang) {
  const en = lang === "en";
  if (day === parts(now).day) return en ? "Today" : "আজ";
  if (day === parts(now - 86_400_000).day) return en ? "Yesterday" : "গতকাল";
  const [y, m, d] = day.split("-").map(Number);
  if (en)
    return `${d} ${MONTHS_EN[m - 1]}${y === Number(parts(now).day.slice(0, 4)) ? "" : ` ${y}`}`;
  return `${bnDigits(String(d))} ${MONTHS[m - 1]}${y === Number(parts(now).day.slice(0, 4)) ? "" : ` ${bnDigits(String(y))}`}`;
}

const TYPE_LABEL = (t: T): Record<ParsedEntry["type"], string> => ({
  expense: t("খরচ", "Expense"),
  income: t("আয়", "Income"),
  debt_lent: t("ধার দিয়েছি", "Lent"),
  debt_borrowed: t("ধার নিয়েছি", "Borrowed"),
  debt_back: t("ফেরত পেলাম", "Got back"),
  debt_repaid: t("শোধ করলাম", "Paid back"),
});

const isDebt = (e: ParsedEntry) =>
  e.type === "debt_lent" || e.type === "debt_borrowed" || e.type === "debt_back" || e.type === "debt_repaid";

/** Words that come before the name people actually go by ("Md rezaul karim" → "Rezaul"). */
const NAME_PREFIXES = new Set([
  "md",
  "mohammad",
  "mohammed",
  "muhammad",
  "mohd",
  "sk",
  "sheikh",
  "mst",
  "mrs",
  "mr",
  "ms",
  "dr",
  "মোঃ",
  "মো",
  "মোহাম্মদ",
  "মুহাম্মদ",
  "শেখ",
  "মোছাঃ",
  "মোসাম্মৎ",
]);

/** The first word of the name after any prefix, with a capital first letter. */
function shortName(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  const word =
    words.find(
      (w) => !NAME_PREFIXES.has(w.toLowerCase().replace(/[.:]+$/, "")),
    ) ??
    words[0] ??
    "";
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** Greeting for the empty chat, by the hour in Dhaka. */
function greeting(fullName: string, t: T) {
  const name = shortName(fullName);
  const hour = parts(Date.now()).hour;
  const bn =
    hour >= 4 && hour < 12
      ? "শুভ সকাল"
      : hour < 16
        ? "শুভ দুপুর"
        : hour < 20
          ? "শুভ সন্ধ্যা"
          : "শুভ রাত্রি";
  const en =
    hour >= 4 && hour < 12
      ? "Good morning"
      : hour < 17
        ? "Good afternoon"
        : "Good evening";
  return name ? t(`${bn}, ${name}`, `${en}, ${name}`) : t(bn, en);
}

/** Taka in the page's own digits, with a real minus sign when below zero. */
const signedTaka = (n: number, lang: Lang) =>
  `${n < 0 ? "−" : ""}${taka(Math.abs(n), lang)}`;

/** Round button of the chat's top bar. */
const TOP_BTN = "round-btn h-11! w-11! shrink-0";

function BotAvatar() {
  return (
    <div
      className="orb mb-1 h-5 w-5 shrink-0 rounded-full"
      aria-hidden="true"
    />
  );
}

function ChatView({
  name,
  history,
  context,
  kept = false,
}: {
  name: string;
  history: HistoryMsg[];
  context: ChatContext;
  /**
   * Drawn from what was kept, for the moment until the fresh chat comes: it leaves a message
   * handed over from another page for that one, which would otherwise lose it when this goes.
   */
  kept?: boolean;
}) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const { openEntry, confirm, toast } = useAppUI();
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    welcome(t),
    ...history.map((h, i) => fromHistory(h, i + 1)),
  ]);
  const [busy, setBusy] = useState(false);
  // Waiting for the AI: a new version is not put in now (components/SilentUpdate).
  useHoldUpdate(busy);
  const nextId = useRef(history.length + 1);
  const endRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  // No `capture` on this one: it opens the gallery, for a photo taken earlier or a payment screenshot.
  const galleryRef = useRef<HTMLInputElement>(null);
  const speech = useSpeech((text) => void send(text, "voice"));
  // The AI needs the server: offline, what is typed stays in the box until it can be sent, and
  // entries go in by the + button's form, which keeps them for later (the offline bar says so).
  const offline = useIsOffline();
  const [draft, setDraft] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langPending, startLang] = useTransition();
  const boxRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  // The text box grows with what is typed, up to about four lines.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 112)}px`;
  }, [draft]);

  // A message handed over from another page arrives here once; so does text shared into the
  // installed app from another app (a bKash/Nagad SMS), sent on to /chat?text=… by the service
  // worker (manifest share_target, public/sw.js), and a shared photo, as /chat?shared=photo.
  // Places where the person chose to type (the voice screen's "Type" button, the app icon's
  // chat shortcut) open /chat?write=1: the text box takes focus, so the keyboard comes up.
  // Safari on iPhone only opens the keyboard for a tap on the box itself, so there the cursor
  // just waits in it. Opening the chat from the nav leaves the keyboard down, keeping the
  // greeting and the quick questions in view.
  useEffect(() => {
    if (kept) return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("write")) {
      window.history.replaceState(null, "", window.location.pathname);
      boxRef.current?.focus();
      return;
    }
    // A photo shared from another app: the service worker kept it (public/sw.js, receiveShare).
    // Taken once and deleted, so a reload does not send it again.
    const sharedPhoto = params.get("shared");
    if (sharedPhoto) {
      window.history.replaceState(null, "", window.location.pathname);
      void takeSharedPhoto(sharedPhoto === "photo");
      return;
    }
    const shared =[params.get("title"), params.get("text")]
      .filter((s) => s?.trim())
      .join("\n")
      .trim()
      .slice(0, 1000);
    if (shared) {
      window.history.replaceState(null, "", window.location.pathname);
      void send(shared, "text");
      return;
    }
    const pending = takePendingMessage();
    if (pending) void send(pending.text, pending.source);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const id = () => nextId.current++;
  const hasUserMsgs = msgs.some((m) => m.kind !== "bot" || m.id !== 0);

  function patch(
    msgId: number,
    change: Partial<Extract<Msg, { kind: "entries" }>>,
  ) {
    setMsgs((all) =>
      all.map((m) =>
        m.id === msgId && m.kind === "entries" ? { ...m, ...change } : m,
      ),
    );
  }

  async function send(text: string, source: "text" | "voice" = "text") {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    const mine = id();
    setMsgs((all) => [
      ...all,
      {
        id: mine,
        kind: "user",
        text: clean,
        at: Date.now(),
        voice: source === "voice",
      },
    ]);

    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, source }),
      });
      await showReply(res, clean, source);
    } catch {
      // Never reached the server (no connection): the words go back in the box, not lost, to send
      // again; the message that never went is taken back.
      setMsgs((all) => [
        ...all.filter((m) => m.id !== mine),
        {
          id: id(),
          kind: "bot",
          text: t(
            "নেট সংযোগ নেই, তাই এখন বুঝতে পারছি না। আপনার লেখা বক্সে রেখে দিলাম, নেট এলে পাঠান। এখনই হিসাব রাখতে + চেপে ফর্মে যোগ করুন।",
            "No connection, so I can't understand it now. Your words are back in the box: send them when you're online. To add an entry now, tap + and use the form.",
          ),
          at: Date.now(),
        },
      ]);
      setDraft((d) => d || clean);
    } finally {
      setBusy(false);
    }
  }

  /** A receipt photo: shrunk here, read by the AI, answered like a typed message. */
  async function sendPhoto(file: File) {
    if (busy) return;
    setBusy(true);
    const label = t("📷 রসিদের ছবি", "📷 Receipt photo");
    setMsgs((all) => [
      ...all,
      { id: id(), kind: "user", text: label, at: Date.now() },
    ]);
    try {
      const photo = await shrinkPhoto(file);
      const res = await fetch("/api/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: photo.data, type: photo.type }),
      });
      await showReply(res, label, "text");
    } catch {
      setMsgs((all) => [
        ...all,
        {
          id: id(),
          kind: "bot",
          text: t(
            "ছবিটি পড়া গেল না। আরও পরিষ্কার ছবি দিয়ে আবার চেষ্টা করুন।",
            "Couldn't read that photo. Try again with a clearer one.",
          ),
          at: Date.now(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  /** The photo shared into the app, from where the service worker left it; or why there is none. */
  async function takeSharedPhoto(kept: boolean) {
    let file: File | null = null;
    if (kept && "caches" in window) {
      try {
        const cache = await caches.open("share-v1");
        const res = await cache.match("/__shared-photo");
        if (res) {
          await cache.delete("/__shared-photo");
          const blob = await res.blob();
          file = new File([blob], "shared", { type: blob.type || "image/jpeg" });
        }
      } catch {
        file = null;
      }
    }
    if (file) return sendPhoto(file);
    setMsgs((all) => [
      ...all,
      {
        id: id(),
        kind: "bot",
        text: t(
          "শেয়ার করা ছবিটি পাওয়া গেল না। আবার শেয়ার করুন, অথবা + চেপে \"গ্যালারি থেকে ছবি\" বেছে নিন।",
          "The shared photo didn't arrive. Share it again, or tap + and choose \"Photo from gallery\".",
        ),
        at: Date.now(),
      },
    ]);
  }

  /** The bot's reply and the entries card for an answer from /api/parse or /api/receipt. */
  async function showReply(
    res: Response,
    rawText: string,
    source: "text" | "voice",
  ) {
    if (!res.ok) throw new Error(String(res.status));
    const data: {
      entries: ParsedEntry[];
      reply: string;
      suggestions?: string[];
      messageId: string | null;
      /** The waiting card this answer corrects: it is shown as set aside. */
      replacedId?: string | null;
    } = await res.json();
    const at = Date.now();
    setMsgs((all) => [
      ...all.map((m) =>
        data.replacedId && m.kind === "entries" && m.dbId === data.replacedId && m.status === "pending"
          ? { ...m, status: "cancelled" as const, replaced: true }
          : m,
      ),
      { id: id(), kind: "bot", text: data.reply, at, suggestions: data.suggestions ?? [] },
      ...(data.entries.length > 0
        ? [
            {
              id: id(),
              kind: "entries" as const,
              entries: data.entries,
              rawText,
              source,
              dbId: data.messageId,
              status: "pending" as const,
              at,
            },
          ]
        : []),
    ]);
  }

  async function save(m: Extract<Msg, { kind: "entries" }>) {
    // A card of plain entries shows as saved at once, and goes to the server behind (kept going
    // if the screen is left: keepalive). Only money paid back waits for the answer, as it is
    // checked against the open dues and may be turned away. If the save fails, the card says so
    // again, and stays waiting in the chat history for next time.
    const quick = !m.entries.some((e) => isPayback(e.type));
    if (quick) {
      haptic("success");
      patch(m.id, { status: "saved" });
    } else patch(m.id, { status: "saving" });
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // A trip on: its expenses get the trip's tag (lib/running-trip).
          entries: tagForTrip(m.entries),
          rawText: m.rawText,
          source: m.source,
          messageId: m.dbId,
        }),
      });
      if (res.status === 422) {
        // Turned away for what it holds (money paid back by someone with no open due): the card
        // waits as it was, and the reason is said, to fix the card or the name.
        const why: { message?: string } = await res.json().catch(() => ({}));
        haptic("error");
        patch(m.id, { status: "pending" });
        setMsgs((all) => [...all, { id: id(), kind: "bot", text: why.message || t("এই কার্ডটি সেভ করা গেল না।", "This card couldn't be saved."), at: Date.now() }]);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      if (!quick) {
        haptic("success");
        patch(m.id, { status: "saved" });
      }
      const data: { warnings?: string[] } = await res.json().catch(() => ({}));
      if (data.warnings?.length) {
        setMsgs((all) => [
          ...all,
          {
            id: id(),
            kind: "bot",
            text: `⚠ ${data.warnings!.join("\n⚠ ")}`,
            at: Date.now(),
          },
        ]);
      }
    } catch {
      haptic("error");
      patch(m.id, { status: "error" });
    }
  }

  async function cancel(m: Extract<Msg, { kind: "entries" }>) {
    patch(m.id, { status: "cancelled" });
    if (m.dbId) {
      try {
        await cancelChatMessage(m.dbId);
      } catch {
        // Cancelled for this session; worst case it shows as pending again after a reload.
      }
    }
  }

  function askClear() {
    confirm({
      title: t("চ্যাট মুছে ফেলবেন?", "Clear the chat?"),
      message: t(
        "চ্যাটের সব মেসেজ মুছে যাবে। সেভ করা হিসাব মুছবে না, তবে সেভ না করা কার্ডগুলো চলে যাবে।",
        "All chat messages will be deleted. Saved entries stay, but unsaved cards will be lost.",
      ),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, clear"),
      onConfirm: async () => {
        const { ok } = await clearChatHistory().catch(() => ({ ok: false }));
        if (ok) setMsgs([welcome(t)]);
        toast(
          ok
            ? t("চ্যাট মুছে নতুন শুরু হয়েছে", "Chat cleared")
            : t(
                "মোছা যায়নি। আবার চেষ্টা করুন।",
                "Couldn't clear. Please try again.",
              ),
        );
      },
    });
  }

  const now = Date.now();
  let lastDay = "";
  const empty = !hasUserMsgs;
  const typing = draft.trim().length > 0;
  const CIRCLE =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-ai-ink transition hover:bg-slate-200 disabled:opacity-50";

  function submit() {
    const text = draft.trim();
    if (!text || busy || offline) return;
    setDraft("");
    void send(text);
  }

  /** বাংলা ↔ English. The page reloads, since every screen is built per language. */
  function switchLang() {
    if (langPending) return;
    startLang(async () => {
      await setLanguage(lang === "bn" ? "en" : "bn");
      window.location.reload();
    });
  }

  // What the ⋮ menu offers.
  const menuItems: {
    label: string;
    icon: LucideIcon;
    onClick?: () => void;
    href?: string;
  }[] = [
    {
      label: t("নতুন চ্যাট", "New chat"),
      icon: SquarePen,
      // On an empty chat there is nothing to clear: it just opens the text box.
      onClick: empty ? () => boxRef.current?.focus() : askClear,
    },
    {
      label: t("দিনের হিসাব", "Daily entries"),
      icon: CalendarDays,
      href: "/calendar",
    },
    {
      label: t("এই মাসের রিপোর্ট", "This month's report"),
      icon: PieChart,
      href: "/dashboard",
    },
    { label: t("বাজেট", "Budget"), icon: Target, href: "/budget" },
    {
      label: t("বাকি/পাওনা তালিকা", "Dues list"),
      icon: HandCoins,
      href: "/dues",
    },
    {
      label: t("খাতসমূহ", "Categories"),
      icon: LayoutGrid,
      href: "/categories",
    },
    {
      label: t("নিয়মিত হিসাব", "Repeating"),
      icon: CalendarClock,
      href: "/recurring",
    },
    {
      label: lang === "bn" ? "Switch to English" : "বাংলায় দেখুন",
      icon: Languages,
      onClick: switchLang,
    },
  ];

  // What the + button offers.
  const addItems: {
    label: string;
    icon: LucideIcon;
    onClick?: () => void;
    href?: string;
  }[] = [
    {
      label: t("রসিদের ছবি", "Receipt photo"),
      icon: Camera,
      onClick: () => photoRef.current?.click(),
    },
    {
      label: t("গ্যালারি থেকে ছবি", "Photo from gallery"),
      icon: Images,
      onClick: () => galleryRef.current?.click(),
    },
    {
      label: t("ফর্মে যোগ", "Add with form"),
      icon: PenLine,
      onClick: () => openEntry(),
    },
    {
      label: t("বাকি/পাওনা", "Dues"),
      icon: HandCoins,
      onClick: () => openEntry("due"),
    },
    { label: t("বিল ভাগ", "Split bill"), icon: Split, href: "/split" },
    { label: t("CSV ইমপোর্ট", "Import CSV"), icon: FileUp, href: "/import" },
    { label: t("বলে হিসাব", "Voice entry"), icon: AudioLines, href: "/voice" },
  ];

  return (
    <section
      aria-label={t("AI চ্যাট", "AI chat")}
      className="flex h-full flex-col bg-shell pt-[env(safe-area-inset-top)] text-ai-ink"
    >
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void sendPhoto(file);
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void sendPhoto(file);
        }}
      />

      {/* Top bar */}
      <div className="flex shrink-0 items-center gap-1.5 px-4 pb-3 pt-4">
        <Link
          href="/search"
          aria-label={t("হিসাব খুঁজুন", "Search entries")}
          className={TOP_BTN}
        >
          <Search className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-[17px] font-bold leading-tight">
            {t("AI চ্যাট", "AI chat")}
          </p>
          <p className="mt-0.5 truncate text-[13px] text-muted">
            {t("ব্যালেন্স", "Balance")}{" "}
            <span
              className={`font-num ${context.income - context.expense < 0 ? "font-semibold text-rose-600" : ""}`}
            >
              {signedTaka(context.income - context.expense, lang)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label={t("আরও", "More")}
          aria-haspopup="dialog"
          className={TOP_BTN}
        >
          <EllipsisVertical className="h-5 w-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-t-4xl border-t border-line bg-ai">
        {empty ? (
          <div className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4">
            <div className="flex flex-1 flex-col items-center gap-1.5 pb-6 pt-4 text-center">
              <h1
                suppressHydrationWarning
                className="text-balance text-base font-bold leading-tight"
              >
                {greeting(name, t)}
              </h1>
              <p className="text-sm text-muted">
                {t("আজ খরচ", "Spent today")}{" "}
                <span className="font-num">
                  {taka(context.todayExpense, lang)}
                </span>{" "}
                · {t("এই মাসে", "This month")}{" "}
                <span className="font-num">{taka(context.expense, lang)}</span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pb-3">
              {QUICK(t).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  disabled={busy}
                  className="min-h-11 rounded-2xl border border-line bg-card px-3.5 py-2.5 text-left text-sm font-medium leading-snug transition hover:border-brand hover:text-brand disabled:opacity-60"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="no-scrollbar flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-4"
            aria-live="polite"
          >
            {msgs.map((m) => {
              // The welcome text is replaced by the greeting screen.
              if (m.kind === "bot" && m.id === 0) return null;
              let separator = null;
              if (m.at !== null) {
                const day = parts(m.at).day;
                if (day !== lastDay) {
                  lastDay = day;
                  separator = (
                    <div className="text-center">
                      {/* "Today" can turn into "Yesterday" between the server's render and the phone's, around midnight. */}
                      <span suppressHydrationWarning className="rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-semibold text-muted">
                        {dayLabel(day, now, lang)}
                      </span>
                    </div>
                  );
                }
              }

              let bubble;
              if (m.kind === "user") {
                bubble = (
                  <div className="flex animate-msg justify-end">
                    <div className="max-w-[80%] whitespace-pre-wrap wrap-break-word rounded-[18px] rounded-br-md bg-brand px-4 py-2.5 text-[15px] leading-relaxed text-white">
                      {m.voice && (
                        <Mic
                          className="mr-1.5 inline h-3.5 w-3.5 align-[-2px] text-white/80"
                          aria-label={t("বলে পাঠানো", "Sent by voice")}
                        />
                      )}
                      {m.text}
                      {m.at !== null && (
                        <span className="ml-2 align-bottom text-[10px] text-white/70">
                          {timeLabel(m.at, lang)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              } else if (m.kind === "bot") {
                // Only the newest reply offers its suggestions: older ones answered older questions.
                const offer = m.suggestions?.length && m.id === msgs.at(-1)?.id && !busy ? m.suggestions : null;
                bubble = (
                  <div className="animate-msg">
                    <div className="flex items-end gap-2.5">
                      <BotAvatar />
                      <div className="max-w-[88%] whitespace-pre-wrap wrap-break-word text-[15px] leading-relaxed">
                        {m.text}
                        {m.at !== null && (
                          <span className="ml-2 align-bottom text-[10px] text-muted">
                            {timeLabel(m.at, lang)}
                          </span>
                        )}
                      </div>
                    </div>
                    {offer && (
                      <div role="group" aria-label={t("পাঠানোর পরামর্শ", "Suggested replies")} className="mt-2 flex flex-wrap gap-1.5 pl-7.5">
                        {offer.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => send(q)}
                            disabled={offline}
                            className="min-h-9 rounded-full border border-line bg-card px-3.5 py-1.5 text-left text-[13px] font-semibold leading-snug text-brand transition hover:border-brand disabled:opacity-60"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              } else {
                const done = m.status === "saved" || m.status === "cancelled";
                bubble = (
                  <div className="animate-msg pl-7.5">
                    <div className="rounded-[20px] border border-line bg-card p-3.5 card-shadow">
                      <ul className="space-y-2.5">
                        {m.entries.map((e, i) => {
                          const debt = isDebt(e);
                          const plus =
                            e.type === "income" || e.type === "debt_lent" || e.type === "debt_back";
                          const payback = e.type === "debt_back" || e.type === "debt_repaid";
                          return (
                            <li key={i} className="flex items-center gap-3">
                              {debt ? (
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                                  <Users className="h-4 w-4" />
                                </span>
                              ) : (
                                <CatIcon name={e.category} size="lg" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-bold text-foreground">
                                  {debt
                                    ? `${e.person || t("অজানা", "Unknown")} — ${payback ? TYPE_LABEL(t)[e.type] : e.type === "debt_lent" ? t("পাবো", "To get") : t("দেবো", "To pay")}`
                                    : e.note || nameIn(e.category, lang)}
                                </p>
                                <p className="truncate text-[11px] text-muted">
                                  {debt
                                    ? `${payback ? t("খোলা হিসাব মিটবে", "Settles the open due") : t("বাকি/পাওনা তালিকায়", "Goes to the dues list")} · ${e.wallet ? walletLabel(walletMeta(e.wallet), lang) : t("ওয়ালেটে নয়", "No wallet")}`
                                    : [quantityLine(e, t, (n) => bn(n, lang), (n) => taka(n, lang)) ?? catalog.categoryLabel(e.category, e.subcategory, lang), e.shop || null, walletLabel(walletMeta(e.wallet), lang), TYPE_LABEL(t)[e.type]].filter(Boolean).join(" · ")}
                                </p>
                              </div>
                              <span
                                className={`font-num text-sm font-extrabold ${plus ? "text-emerald-600" : "text-rose-600"} ${
                                  m.status === "cancelled"
                                    ? "line-through opacity-50"
                                    : ""
                                }`}
                              >
                                {plus ? "+" : "-"}
                                {taka(e.amount, lang)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {/* A bill said to be shared ("৪ জনে ভাগ"): split it instead, this card set aside. */}
                      {!done &&
                        m.status !== "saving" &&
                        m.entries
                          .filter((e) => (e.split ?? 0) >= 2)
                          .map((e, i) => {
                            const names = (e.split_names ?? "").split(",").map((x) => x.trim()).filter(Boolean);
                            const q = new URLSearchParams({ total: String(e.amount), title: e.note.replace(/#\S+/g, "").trim(), n: String(Math.max(0, (e.split ?? 0) - 1 - names.length)) });
                            if (names.length) q.set("names", names.join(","));
                            return (
                              <Link
                                key={`split-${i}`}
                                href={`/split?${q}`}
                                onClick={() => void cancel(m)}
                                className="mt-2.5 flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-amber-50 px-3 text-xs font-bold text-amber-700"
                              >
                                <Split className="h-3.5 w-3.5" aria-hidden="true" />
                                {t(`${bn(e.split ?? 0, lang)} জনে ভাগ করুন`, `Split it ${e.split} ways`)}
                              </Link>
                            );
                          })}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                        {done || m.status === "saving" ? (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${
                              m.status === "saved"
                                ? "text-emerald-700"
                                : "text-muted"
                            }`}
                          >
                            {m.status === "saved" && (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {m.status === "saving"
                              ? t("সেভ হচ্ছে…", "Saving…")
                              : m.status === "saved"
                                ? t("সংরক্ষিত হয়েছে", "Saved")
                                : m.replaced
                                  ? t("ঠিক করে নিচে নতুন কার্ড দিয়েছি", "Corrected in the card below")
                                  : t("বাতিল করা হয়েছে", "Cancelled")}
                          </span>
                        ) : (
                          <>
                            <span className="text-xs font-semibold text-muted">
                              {m.status === "error" ? (
                                <span className="text-rose-600">
                                  {t(
                                    "সেভ হয়নি। আবার চেষ্টা করুন।",
                                    "Couldn't save. Please try again.",
                                  )}
                                </span>
                              ) : (
                                t("ঠিক আছে তো?", "Look right?")
                              )}
                            </span>
                            <span className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => cancel(m)}
                                className="min-h-9 rounded-full px-3 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                              >
                                {t("বাতিল", "Cancel")}
                              </button>
                              <button
                                type="button"
                                onClick={() => save(m)}
                                className="min-h-9 rounded-full bg-brand px-4 text-xs font-bold text-white hover:bg-[#0E6B4B]"
                              >
                                {t("সেভ করুন", "Save")}
                              </button>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={m.id} className="contents">
                  {separator}
                  {bubble}
                </div>
              );
            })}

            {busy && (
              <div className="flex animate-msg items-end gap-2.5">
                <BotAvatar />
                <div className="rounded-[18px] border border-line bg-card px-4 py-2.5">
                  <span
                    className="typing inline-flex gap-1 py-1.5"
                    aria-label={t("লিখছে", "Typing")}
                  >
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}

        {speech.error && !speech.listening && (
          <p
            role="alert"
            className="px-4 pb-1 text-center text-xs font-semibold text-rose-600"
          >
            {speech.error}
          </p>
        )}

        {/* pb-9: the nav's raised AI chat button rises about 26px into this space. While typing on a
            phone the nav is hidden (globals.css), so the box sits right above the keyboard. */}
        <div data-composer className="shrink-0 px-4 pb-9 pt-1">
          {speech.listening ? (
            <div
              role="region"
              aria-label={t("শুনছি", "Listening")}
              className="listening flex animate-pop flex-col items-center gap-3 rounded-[26px] border border-line bg-card px-4 pb-4 pt-3.5 card-shadow"
            >
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand">
                <span
                  className="h-2 w-2 animate-pulse rounded-full bg-rose-500"
                  aria-hidden="true"
                />
                {t("শুনছি", "Listening")}
              </p>
              <p
                aria-live="polite"
                className="min-h-7 w-full wrap-break-word text-center text-lg font-medium leading-7"
              >
                {speech.interim || (
                  <span className="text-muted">
                    {t("বলুন, কী খরচ করলেন…", "Say what you spent…")}
                  </span>
                )}
              </p>
              <Wave />
              <div className="grid w-full grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={speech.cancel}
                  className="min-h-11 rounded-full border border-line text-[13px] font-semibold text-rose-700 hover:bg-rose-50"
                >
                  {t("বাতিল", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={speech.stop}
                  className="min-h-11 rounded-full bg-brand text-[13px] font-bold text-white hover:bg-[#0E6B4B]"
                >
                  {t("পাঠান", "Send")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const heard = speech.interim;
                    speech.cancel();
                    setDraft(heard);
                  }}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-full border border-line text-[13px] font-semibold text-foreground hover:bg-slate-50"
                >
                  <Keyboard className="h-4 w-4" />
                  {t("লিখুন", "Type")}
                </button>
              </div>
            </div>
          ) : (
            <>
              {empty && (
                <Link
                  href="/voice"
                  className="mb-2.5 ml-auto flex w-fit items-center gap-2 rounded-xl bg-[#1F2A26] px-3.5 py-2 text-[13px] font-semibold text-white"
                >
                  <AudioLines className="h-4 w-4" />
                  {t(
                    "নতুন: মুখে বলে হিসাব রাখুন",
                    "New: track your money by voice",
                  )}
                </Link>
              )}
              <form autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
                className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card px-3 pb-3 pt-3.5 card-shadow focus-within:border-brand"
              >
                <label htmlFor="aiInput" className="sr-only">
                  {t("বার্তা লিখুন", "Type a message")}
                </label>
                <textarea
                  id="aiInput"
                  data-hide-nav
                  ref={boxRef}
                  rows={1}
                  value={draft}
                  maxLength={500}
                  // Enter sends here, so the keyboard's key says so.
                  enterKeyHint="send"
                  onChange={(e) => setDraft(e.target.value)}
                  // Once the keyboard is up and the screen has shrunk, show the latest message again.
                  onFocus={() =>
                    setTimeout(
                      () => endRef.current?.scrollIntoView({ block: "end" }),
                      350,
                    )
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  placeholder={
                    offline
                      ? t("নেট নেই · + চেপে হিসাব যোগ করুন", "Offline · tap + to add an entry")
                      : t("জিজ্ঞেস করুন বা খরচ লিখুন", "Ask, or type an entry")
                  }
                  className="max-h-28 resize-none bg-transparent px-1.5 text-[17px] leading-relaxed text-foreground placeholder:text-muted focus:outline-hidden"
                />
                {/* Taps here keep the keyboard open: losing focus would bring the nav back and move the
                    buttons under the finger before the tap lands. Buttons that leave the box close it. */}
                <div
                  className="flex items-center gap-2"
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      boxRef.current?.blur();
                      setAddOpen(true);
                    }}
                    disabled={busy}
                    aria-label={t("যোগ করুন", "Add")}
                    className={CIRCLE}
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                  <div className="flex-1" />
                  {speech.supported && (
                    <button
                      type="button"
                      onClick={() => {
                        boxRef.current?.blur();
                        speech.start();
                      }}
                      disabled={busy || offline}
                      aria-label={t("বলে লিখুন", "Dictate")}
                      className={CIRCLE}
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  )}
                  {typing ? (
                    <button
                      type="submit"
                      disabled={busy || offline}
                      aria-label={t("পাঠান", "Send")}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white hover:bg-[#0E6B4B] disabled:opacity-50"
                    >
                      <ArrowUp className="h-5 w-5" />
                    </button>
                  ) : (
                    <span className="relative h-12 w-12 shrink-0">
                      {empty && (
                        <span
                          className="orb-ripple pointer-events-none absolute -inset-0.5 rounded-full border-2 border-brand"
                          aria-hidden="true"
                        />
                      )}
                      <Link
                        href="/voice"
                        aria-label={t("ভয়েসে হিসাব রাখুন", "Track by voice")}
                        className="relative flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-emerald-900/20 hover:bg-[#0E6B4B]"
                      >
                        <AudioLines className="h-5 w-5" />
                      </Link>
                    </span>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {menuOpen && (
        <Sheet
          title={t("আরও", "More")}
          tall={false}
          onClose={() => setMenuOpen(false)}
        >
          <ul className="px-3 pb-6 pt-2">
            {menuItems.map((a) => {
              const Icon = a.icon;
              const inner = (
                <>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </span>
                  {a.label}
                </>
              );
              const cls =
                "flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left text-[15px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60";
              return (
                <li key={a.label}>
                  {a.href ? (
                    <Link
                      href={a.href}
                      onClick={() => setMenuOpen(false)}
                      className={cls}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={a.icon === Languages && langPending}
                      onClick={() => {
                        if (a.icon !== Languages) setMenuOpen(false);
                        a.onClick?.();
                      }}
                      className={cls}
                    >
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}

      {addOpen && (
        <Sheet
          title={t("কী যোগ করবেন?", "What to add?")}
          tall={false}
          onClose={() => setAddOpen(false)}
        >
          <div className="grid grid-cols-3 gap-2.5 px-5 pb-6 pt-4">
            {addItems.map((a) => {
              const Icon = a.icon;
              const inner = (
                <>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </span>
                  {a.label}
                </>
              );
              const cls =
                "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50 px-2 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-100";
              return a.href ? (
                <Link
                  key={a.label}
                  href={a.href}
                  onClick={() => setAddOpen(false)}
                  className={cls}
                >
                  {inner}
                </Link>
              ) : (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => {
                    setAddOpen(false);
                    a.onClick?.();
                  }}
                  className={cls}
                >
                  {inner}
                </button>
              );
            })}
          </div>
          <p className="px-5 pb-6 text-xs leading-relaxed text-slate-500">
            {t(
              "রসিদের ছবি দিলে টাকার অঙ্ক নিজে থেকে বসিয়ে দেবে। সেভের আগে আপনি দেখে নেবেন।",
              "A receipt photo fills in the amounts for you. You check them before saving.",
            )}
          </p>
        </Sheet>
      )}
    </section>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function ChatClient(props: import("react").ComponentProps<typeof ChatView>) {
  useRememberScreen("chat", props);
  return <ChatView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function ChatRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="chat" fallback={children} view={(props: import("react").ComponentProps<typeof ChatView>) => <ChatView {...props} kept />} />;
}
