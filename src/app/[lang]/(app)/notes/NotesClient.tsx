"use client";

import {
  ArrowLeft,
  Check,
  ChevronRight,
  CloudOff,
  Folder,
  FolderOpen,
  FolderPlus,
  ListChecks,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Redo2,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  TextAlignStart,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { FloatCard, Sheet } from "@/components/Sheet";
import { bn, shortDate, taka } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { markSent, ownNotes, putNote, readOutbox, serverOutbox, subscribeOutbox, takeNote, type OutboxItem } from "@/lib/note-outbox";
import { useIsOffline } from "@/lib/use-offline";
import { sessionUserId } from "@/lib/offline-queue";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { radioKeys } from "@/lib/radio-keys";
import { deleteForever, deleteNote, markNoteDone, removeFolder, renameFolder, restoreNote, saveNote, setFolderColor } from "./actions";
import { focusField, focusOnOpen } from "@/lib/focus";
import { useSpeech } from "@/lib/useSpeech";
import { useBackClose } from "@/lib/use-back-close";
import { haptic } from "@/lib/haptic";
import { addSpoken, isList, listForChat, listTotals, moneyIn, readable, toList, toText } from "@/lib/note-list";
import ListEditor from "./ListEditor";

export interface Note {
  id: string;
  title: string;
  body: string;
  /** Folder name, "" for none. */
  folder: string;
  /** When the note was last sent to the AI chat to become entries. */
  doneAt: string | null;
  /** When it went to "সম্প্রতি মোছা"; null for a note in use. */
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Written or deleted without a connection, waiting in this phone to be sent. */
  pending?: boolean;
}

/** Text the AI chat takes from one message. */
const CHAT_MAX = 1000;
/** Pause in typing before the note is saved. */
const SAVE_AFTER_MS = 700;
/** Typing closer together than this is undone in one step. */
const UNDO_GROUP_MS = 800;
const KEEP_DELETED_DAYS = 30;

// How many days a deleted note has before it is gone for good, counted in Dhaka days and never below one.
function daysLeft(deletedAt: string, today: string) {
  const day = new Date(deletedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const gone = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  return Math.max(1, KEEP_DELETED_DAYS - (Number.isFinite(gone) ? gone : 0));
}
const FOLDER_MAX = 40;

const dhakaDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const cleanName = (v: string) => v.replace(/\s+/g, " ").trim().slice(0, FOLDER_MAX);

/** "২:৫৭ AM" for today, "১২ ডিসে" before; as the phone's notes app shows it. */
function when(iso: string, today: string, lang: Lang) {
  const day = dhakaDay(iso);
  if (day === today) {
    return new Date(iso).toLocaleTimeString(lang === "en" ? "en-US" : "bn-BD", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });
  }
  return shortDate(day, lang) + (day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${bn(Number(day.slice(0, 4)), lang).replace(/,/g, "")}`);
}

/** The year of a YYYY-MM-DD day, in Bangla digits for Bangla. */
const yearText = (day: string, lang: Lang) => (lang === "en" ? day.slice(0, 4) : day.slice(0, 4).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]));

/** What a card shows: the title, or the first line of the text. */
// A list's first item reads "☐ চাল ৮০০", not "- [ ] চাল ৮০০".
const headline = (n: Pick<Note, "title" | "body">) => n.title.trim() || readable(n.body.trim().split("\n")[0] || "");

/** The colours a folder can be given, as stored in note_folder_colors. */
const FOLDER_COLORS: Record<string, string> = {
  sky: "text-sky-300",
  teal: "text-teal-300",
  green: "text-green-300",
  yellow: "text-yellow-400",
  orange: "text-orange-300",
  pink: "text-pink-300",
  violet: "text-violet-300",
  slate: "text-slate-400",
};
const FOLDER_COLOR_NAMES: Record<string, readonly [string, string]> = {
  sky: ["আকাশি", "Sky"],
  teal: ["সবুজাভ নীল", "Teal"],
  green: ["সবুজ", "Green"],
  yellow: ["হলুদ", "Yellow"],
  orange: ["কমলা", "Orange"],
  pink: ["গোলাপি", "Pink"],
  violet: ["বেগুনি", "Violet"],
  slate: ["ধূসর", "Grey"],
};
/** The colour a folder gets until one is picked: the same one every time, from its name. */
function nameColor(name: string) {
  const keys = Object.keys(FOLDER_COLORS).slice(0, 7);
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return keys[h % keys.length];
}
const colorOf = (name: string, picked: Record<string, string>) => (FOLDER_COLORS[picked[name]] ? picked[name] : nameColor(name));
/** Picked folder colours, for the sheets and the editor drawn outside the list. */
const FolderColors = createContext<Record<string, string>>({});
function useFolderTone() {
  const picked = use(FolderColors);
  return (name: string) => FOLDER_COLORS[colorOf(name, picked)];
}

/** Shown when something needs the internet (the AI chat, folders, emptying the bin). */
const NEED_NET = ["ইন্টারনেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "This needs the internet. Try again once you're online."] as const;

/**
 * Sends one note's waiting change. The server's answer, or null when there was nothing to send
 * or no connection (it waits, and goes with the rest later).
 */
function sendNote(id: string): Promise<{ ok: boolean; message: string } | null> {
  // One at a time, in the order asked: an older text sent late can never overwrite a newer one.
  const next = sending.then(() => sendNow(id));
  sending = next.catch(() => null);
  return next;
}
let sending: Promise<unknown> = Promise.resolve();
async function sendNow(id: string): Promise<{ ok: boolean; message: string } | null> {
  const item = readOutbox().find((x) => x.note.id === id && !x.sent);
  if (!item || !navigator.onLine) return null;
  try {
    const { title, body, folder } = item.note;
    const res = item.op === "save" ? await saveNote({ id, title, body, folder }) : await deleteNote(id);
    if (res.ok) markSent(id, item.at);
    return res;
  } catch {
    return null;
  }
}

/** Sends what is still waiting, oldest first, into the account it was written in. */
async function sendOutbox(me: string | null) {
  for (const item of ownNotes(readOutbox(), me)
    .filter((x) => !x.sent)
    .sort((a, b) => a.at - b.at)) {
    if (!navigator.onLine) return;
    await sendNote(item.note.id);
  }
}

/** Whether the server's list now shows a sent change, so the phone's copy can go. */
function caughtUp(item: OutboxItem, notes: Note[]): boolean {
  const n = notes.find((x) => x.id === item.note.id);
  if (item.op === "delete") return !n || !!n.deletedAt;
  return !!n && n.title === item.note.title && n.body === item.note.body && n.folder === item.note.folder;
}
/** A sent change kept longer than this goes anyway: the list has surely been fetched since. */
const SENT_KEEP_MS = 120_000;

/** The server's notes with what this phone still has to send laid over them. */
function withOutbox(notes: Note[], waiting: OutboxItem[]): Note[] {
  if (!waiting.length) return notes;
  const byId = new Map(waiting.map((x) => [x.note.id, x]));
  const out = notes.map((n) => {
    const w = byId.get(n.id);
    if (!w) return n;
    byId.delete(n.id);
    return { ...n, ...w.note, deletedAt: w.op === "delete" ? new Date(w.at).toISOString() : null, pending: true };
  });
  for (const w of byId.values()) {
    if (w.op === "save") out.unshift({ ...w.note, deletedAt: null, pending: true });
  }
  return out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

type View = { kind: "all" } | { kind: "none" } | { kind: "folder"; name: string } | { kind: "trash" };

function NotesView({
  notes: saved,
  colors: savedColors,
  missing,
  ready,
  today,
  kept = false,
}: {
  /** Drawn from what was kept, until the fresh list comes: that one sends notes written offline. */
  kept?: boolean;
  notes: Note[];
  /** Folder name → colour the user picked for it. */
  colors: Record<string, string>;
  missing: boolean;
  ready: boolean;
  today: string;
}) {
  const t = useT();
  // A colour just picked shows at once, before the server's answer comes back.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const colors = { ...savedColors, ...picked };
  const folderTone = (name: string) => FOLDER_COLORS[colorOf(name, colors)];
  const lang = useLang();
  const router = useRouter();
  const { toast, confirm } = useAppUI();
  const [me, setMe] = useState<string | null>(null);
  const outbox = useSyncExternalStore(subscribeOutbox, readOutbox, serverOutbox);
  const notes = withOutbox(saved, ownNotes(outbox, me));
  const offline = useIsOffline();

  // A sent change leaves the phone once the server's list shows it.
  useEffect(() => {
    for (const item of readOutbox()) if (item.sent && (caughtUp(item, saved) || Date.now() - item.at > SENT_KEEP_MS)) takeNote(item.note.id);
  }, [saved, outbox]);

  /** Sends a note's change now, in the background: the list already shows it. */
  function sendSoon(id: string) {
    void sendNote(id).then((res) => {
      if (res && !res.ok) toast(res.message);
      else if (res) router.refresh();
    });
  }

  // Notes written offline go out as soon as there is a connection, then the list is reloaded.
  useEffect(() => {
    if (kept) return;
    let alive = true;
    const send = async (who: string | null) => {
      if (!ownNotes(readOutbox(), who).length) return;
      await sendOutbox(who);
      if (alive) router.refresh();
    };
    void sessionUserId().then((who) => {
      if (!alive) return;
      setMe(who);
      void send(who);
    });
    const onOnline = () => void sessionUserId().then(send);
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
    };
  }, [router, kept]);

  /** Runs something that needs the server; offline, says so instead of failing silently. */
  async function online(run: () => Promise<{ message: string }>) {
    try {
      toast((await run()).message);
    } catch {
      toast(t(...NEED_NET));
    }
  }
  const [query, setQuery] = useState("");
  /** The search box opens from the icon beside the title. */
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState<Note | null>(null);
  const [tab, setTab] = useState<"all" | "folders">("all");
  /** A list opened from the folders tab. */
  const [view, setView] = useState<View | null>(null);
  const [naming, setNaming] = useState<{ kind: "new" } | { kind: "rename"; name: string } | { kind: "move"; note: Note } | null>(null);
  /** The note pressed and held: its sheet offers moving it to a folder, or deleting it. */
  const [acting, setActing] = useState<Note | null>(null);
  /** The folder pressed and held: its card offers delete, rename and colour. */
  const [holding, setHolding] = useState<string | null>(null);
  // The clock is read once, on the phone, for what counts as "deleted more than 30 days ago".
  const [now] = useState(() => Date.now());

  const live = notes.filter((n) => !n.deletedAt);
  const press = useLongPress((id) => {
    const n = live.find((x) => x.id === id);
    if (n) setActing(n);
  });
  const cutoff = new Date(now - KEEP_DELETED_DAYS * 86_400_000).toISOString();
  const trash = notes.filter((n) => n.deletedAt && n.deletedAt > cutoff).sort((a, b) => ((a.deletedAt ?? "") < (b.deletedAt ?? "") ? 1 : -1));

  // A folder is the notes that share its name; newest-touched folder first.
  const folderList = [
    ...live
      .reduce((m, n) => {
        if (!n.folder) return m;
        const f = m.get(n.folder) ?? { name: n.folder, count: 0, latest: n.updatedAt };
        f.count += 1;
        if (n.updatedAt > f.latest) f.latest = n.updatedAt;
        return m.set(n.folder, f);
      }, new Map<string, { name: string; count: number; latest: string }>())
      .values(),
  ].sort((a, b) => (a.latest < b.latest ? 1 : -1));
  const folderNames = folderList.map((f) => f.name);
  const unfiled = live.filter((n) => !n.folder);

  // A folder emptied (its last note moved or deleted) is gone: back to the folder list.
  const current: View | null = tab === "all" ? { kind: "all" } : view?.kind === "folder" && !folderNames.includes(view.name) ? null : view;
  const inFolder = current?.kind === "folder" ? current.name : null;

  const base =
    current?.kind === "folder" ? live.filter((n) => n.folder === current.name) : current?.kind === "none" ? unfiled : current?.kind === "trash" ? trash : live;
  const q = query.trim().toLowerCase();
  const shown = q ? base.filter((n) => `${n.title}\n${n.body}\n${n.folder}`.toLowerCase().includes(q)) : base;

  const count = (n: number) => t(`${bn(n)}টি নোট`, `${n} ${n === 1 ? "note" : "notes"}`);

  function startNew(folder = inFolder ?? "") {
    const at = new Date().toISOString();
    setOpen({ id: crypto.randomUUID(), title: "", body: "", folder, doneAt: null, deletedAt: null, createdAt: at, updatedAt: at });
  }

  async function remove(n: Note) {
    setOpen(null);
    // Written on this phone and never sent: the server has nothing to delete.
    const local = n.pending && !saved.some((x) => x.id === n.id);
    if (local) takeNote(n.id);
    else await putNote("delete", n);
    toast(local || !offline ? t("নোট মুছে ফেলা হয়েছে", "Note deleted") : t("নোট মুছেছে, নেট এলে সার্ভার থেকেও মুছবে", "Note deleted; the server follows once online"), {
      label: t("ফেরান", "Undo"),
      run: () => {
        if (n.pending) return void putNote("save", n);
        // Not sent yet: the delete is simply forgotten; sent already: the note comes back from the bin.
        if (readOutbox().some((x) => x.note.id === n.id && x.op === "delete" && !x.sent)) return void takeNote(n.id);
        takeNote(n.id);
        void online(() => restoreNote(n));
      },
    });
    if (!local) sendSoon(n.id);
  }

  /** Puts a note in another folder ("" for none). Offline, it waits on this phone like any other save. */
  async function move(n: Note, folder: string) {
    setActing(null);
    if (n.folder === folder) return;
    const done = folder ? t(`"${folder}"-এ সরানো হলো`, `Moved to "${folder}"`) : t("ফোল্ডার থেকে বের করা হলো", "Taken out of its folder");
    await putNote("save", { ...n, folder, updatedAt: new Date().toISOString() });
    toast(offline ? t(`${done}, নেট এলে সার্ভারেও যাবে`, `${done}; the server follows once online`) : done);
    sendSoon(n.id);
  }

  async function paintFolder(name: string, color: string) {
    setPicked((p) => ({ ...p, [name]: color }));
    let res: { ok: boolean; message: string } | null = null;
    try {
      res = await setFolderColor(name, color);
    } catch {
      res = { ok: false, message: t(...NEED_NET) };
    }
    if (!res.ok) {
      setPicked((p) => {
        const rest = { ...p };
        delete rest[name];
        return rest;
      });
      toast(res.message);
    }
  }

  function dropFolder(name: string) {
    confirm({
      title: t("ফোল্ডার মুছবেন?", "Remove this folder?"),
      message: t(`"${name}" ফোল্ডারটি মুছবে, কিন্তু ভেতরের নোটগুলো থাকবে, "ফোল্ডার ছাড়া"-তে।`, `"${name}" goes, but its notes stay, under "No folder".`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, remove"),
      onConfirm: () =>
        online(async () => {
          const res = await removeFolder(name);
          if (res.ok) setView(null);
          return res;
        }),
    });
  }

  function purge(n?: Note) {
    confirm({
      title: n ? t("চিরতরে মুছবেন?", "Delete for good?") : t("সব মোছা নোট চিরতরে মুছবেন?", "Delete all of them for good?"),
      message: n ? t(`"${headline(n)}" আর ফেরানো যাবে না।`, `"${headline(n)}" can't be brought back.`) : t("এগুলো আর ফেরানো যাবে না।", "They can't be brought back."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: () => online(() => deleteForever(n?.id)),
    });
  }

  // Text tabs with a short line under the one in use, as in the phone's notes app.
  const tabBtn = (on: boolean) =>
    `relative min-h-11 text-[15px] transition after:absolute after:bottom-[-1px] after:left-1/2 after:h-[3px] after:w-7 after:-translate-x-1/2 after:rounded-full after:transition ${
      on ? "font-bold text-emerald-700 after:bg-emerald-600" : "font-semibold text-slate-400 after:bg-transparent hover:text-slate-600"
    }`;
  const iconBtn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200";

  const listTitle =
    current?.kind === "folder"
      ? current.name
      : current?.kind === "none"
        ? t("ফোল্ডার ছাড়া", "No folder")
        : current?.kind === "trash"
          ? t("সম্প্রতি মোছা", "Recently deleted")
          : t("সব নোট", "All notes");

  return (
    // At least the screen's height, so "নতুন নোট" sits at the bottom even when the list is short.
    <div className="flex min-h-full flex-col gap-3.5 px-4 pb-3 pt-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("নোট", "Notes")}</h2>
          <p className="text-xs text-slate-500">{t("যা মনে আসে লিখে রাখুন, পরে এক চাপে হিসাবে তুলুন", "Jot things down, then turn them into entries with one tap")}</p>
        </div>
        {current !== null && base.length > 0 && (
          <button
            type="button"
            aria-expanded={searching || !!query}
            aria-controls="note-search"
            onClick={() => {
              if (searching || query) setQuery("");
              setSearching((v) => !(v || query));
            }}
            aria-label={t("নোট খুঁজুন", "Search notes")}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white ring-1 transition ${
              searching || query ? "text-emerald-700 ring-emerald-400" : "text-slate-500 ring-slate-200 hover:text-emerald-700"
            }`}
          >
            <Search className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {ready && !missing && (
        <div className="-mx-4 grid grid-cols-2 border-b border-slate-200 px-4" role="group" aria-label={t("দেখার ধরন", "View")}>
          <button type="button" aria-pressed={tab === "all"} onClick={() => setTab("all")} className={tabBtn(tab === "all")}>
            {t("সব", "All")}
          </button>
          <button
            type="button"
            aria-pressed={tab === "folders"}
            onClick={() => {
              setTab("folders");
              setView(null);
              setQuery("");
            }}
            className={tabBtn(tab === "folders")}
          >
            {t("ফোল্ডার", "Folders")}
          </button>
        </div>
      )}

      {tab === "folders" && current !== null && current.kind !== "trash" && (
        // One compact row for a folder: back, its colour and name, how many notes, and a menu for the rest.
        <div className="flex items-center gap-1 rounded-xl bg-white py-1 pl-1 pr-1 ring-1 ring-slate-900/5">
          <button type="button" onClick={() => setView(null)} aria-label={t("সব ফোল্ডার", "All folders")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-50 hover:text-emerald-700">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <Folder
            className={`h-5 w-5 shrink-0 ${current.kind === "folder" ? folderTone(current.name) : "text-slate-400"}`}
            fill={current.kind === "folder" ? "currentColor" : "none"}
            aria-hidden="true"
          />
          <h2 className="ml-1.5 min-w-0 truncate text-base font-bold text-slate-900">{listTitle}</h2>
          <span className="font-num ml-1.5 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500" aria-label={count(base.length)}>
            {bn(base.length)}
          </span>
          <span className="flex-1" />
          {current.kind === "folder" && (
            <FolderMenu onRename={() => setNaming({ kind: "rename", name: current.name })} onRemove={() => dropFolder(current.name)} />
          )}
        </div>
      )}

      {tab === "folders" && current?.kind === "trash" && (
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setView(null)} aria-label={t("সব ফোল্ডার", "All folders")} className={`${iconBtn} text-slate-600 hover:text-emerald-700`}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-slate-900">{listTitle}</p>
            <p className="text-xs text-slate-500">
              {count(base.length)}
              {t(` · ${bn(KEEP_DELETED_DAYS)} দিন পর নিজে মুছে যায়`, ` · gone for good after ${KEEP_DELETED_DAYS} days`)}
            </p>
          </div>
          {trash.length > 0 && (
            <button type="button" onClick={() => purge()} className="min-h-10 shrink-0 rounded-xl px-3 text-xs font-bold text-rose-600 ring-1 ring-slate-200 hover:bg-rose-50">
              {t("সব মুছুন", "Delete all")}
            </button>
          )}
        </div>
      )}

      {current !== null && base.length > 0 && (searching || !!query) && (
        <div className="relative" id="note-search">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            {...focusOnOpen()}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                setSearching(false);
              }
            }}
            aria-label={t("নোট খুঁজুন", "Search notes")}
            placeholder={t("নোট খুঁজুন", "Search notes")}
            className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-9 pr-3 text-sm transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>
      )}

      {current === null ? (
        // Each folder in its own light box, like the notes, so it reads as something to open.
        <div className="space-y-4">
          {/* "All notes" lives in the সব tab, so only the user's own folders are listed here. "No folder" shows
              only when there is something to sort: at least one folder, and notes still outside every folder. */}
          {folderList.length === 0 ? (
            // The empty box is itself the way to make the first folder, as many people tap it first.
            <button
              type="button"
              onClick={() => setNaming({ kind: "new" })}
              disabled={missing}
              className="w-full rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center transition hover:border-emerald-400 active:bg-slate-50 disabled:opacity-60"
            >
              <FolderPlus className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
              <span className="mt-2 block text-sm font-bold text-slate-800">{t("এখনো কোনো ফোল্ডার নেই", "No folders yet")}</span>
              <span className="mt-1 block text-xs text-slate-500">{t("এখানে চাপ দিয়ে একটা বানান, যেমন: বাজার", "Tap here to make one, e.g. Groceries")}</span>
            </button>
          ) : (
            <ul className="space-y-1.5">
              {unfiled.length > 0 && (
                <FolderRow icon={<Folder className="h-6 w-6 text-slate-400" />} name={t("ফোল্ডার ছাড়া", "No folder")} n={unfiled.length} onOpen={() => setView({ kind: "none" })} />
              )}
              {folderList.map((f) => (
                <FolderRow
                  key={f.name}
                  icon={<Folder className={`h-6 w-6 ${folderTone(f.name)}`} fill="currentColor" />}
                  name={f.name}
                  n={f.count}
                  onOpen={() => setView({ kind: "folder", name: f.name })}
                  onHold={() => setHolding(f.name)}
                />
              ))}
            </ul>
          )}
          {/* Deleted notes sit apart from the folders, under their own divider, so nobody mistakes them for a folder. */}
          <section aria-labelledby="deleted-notes" className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
              <h2 id="deleted-notes" className="text-[11px] font-bold text-slate-400">
                {t("মোছা নোট", "Deleted notes")}
              </h2>
              <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
            </div>
            <button
              type="button"
              onClick={() => setView({ kind: "trash" })}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-rose-300 active:bg-slate-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50" aria-hidden="true">
                <Trash2 className="h-4.5 w-4.5 text-rose-500" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-900">{t("সম্প্রতি মোছা", "Recently deleted")}</span>
                <span className="block truncate text-[11px] text-slate-400">{t("৩০ দিন পর্যন্ত ফেরানো যায়", "Can be brought back for 30 days")}</span>
              </span>
              {trash.length > 0 && (
                <span className="font-num min-w-6 rounded-full bg-rose-500 px-1.5 py-0.5 text-center text-[11px] font-bold text-white">
                  {bn(trash.length)}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
            </button>
          </section>
        </div>
      ) : live.length === 0 && current.kind !== "trash" ? (
        // Like the empty folders box: tapping it starts the first note.
        <button
          type="button"
          onClick={() => startNew()}
          disabled={missing}
          className="w-full rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center transition hover:border-emerald-400 active:bg-slate-50 disabled:opacity-60"
        >
          <NotebookPen className="mx-auto h-8 w-8 text-emerald-600" aria-hidden="true" />
          <span className="mt-2 block text-sm font-bold text-slate-800">{t("এখনো কোনো নোট নেই", "No notes yet")}</span>
          <span className="mt-1 block text-xs text-slate-500">
            {t("এখানে চাপ দিয়ে লিখুন, যেমন: \"শনিবার বাজার ৪৯০ টাকা\"", "Tap here to write one, e.g. \"Saturday groceries 490 taka\"")}
          </span>
        </button>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-xs text-slate-400">
          {q ? t("এই কথা দিয়ে কোনো নোট নেই।", "No note has these words.") : current.kind === "trash" ? t("মোছা কোনো নোট নেই।", "No deleted notes.") : t("এখানে কোনো নোট নেই।", "No notes here.")}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((n) =>
            current.kind === "trash" ? (
              <li key={n.id} className="flex items-center gap-2 rounded-xl bg-white py-2 pl-3 pr-2 ring-1 ring-slate-900/5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold leading-snug text-slate-900">{headline(n)}</span>
                  <span className="block truncate text-[11px] leading-snug text-slate-400">
                    {t("মোছা হয়েছে", "Deleted")} {when(n.deletedAt ?? n.updatedAt, today, lang)} ·{" "}
                    {t(`${bn(daysLeft(n.deletedAt ?? n.updatedAt, today))} দিন বাকি`, `${daysLeft(n.deletedAt ?? n.updatedAt, today)} days left`)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void online(() => restoreNote(n))}
                  aria-label={t(`"${headline(n)}" ফেরান`, `Restore "${headline(n)}"`)}
                  className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100"
                >
                  <RotateCcw className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => purge(n)}
                  aria-label={t(`"${headline(n)}" চিরতরে মুছুন`, `Delete "${headline(n)}" for good`)}
                  className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
                </button>
              </li>
            ) : (
              <li key={n.id}>
                {/* A light box per note, with its day in a small tile on the right: today's tile is solid green. */}
                {/* Press and hold (or right-click, or the menu key) for Move and Delete. */}
                <button
                  type="button"
                  onClick={() => press.clicked() && setOpen(n)}
                  {...press.bind(n.id)}
                  className="flex w-full select-none items-center gap-2.5 rounded-xl bg-white py-1.5 pl-3 pr-1.5 text-left [-webkit-touch-callout:none] ring-1 ring-slate-900/5 transition hover:ring-emerald-300 active:bg-slate-50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold leading-snug text-slate-900">{headline(n)}</span>
                    {/* The tile has the day, so this line adds only the time (today) or the year (another year),
                        then the folder as a coloured dot and the state, joined by "·". Kept one line high when empty. */}
                    <span className="flex min-h-4 items-center gap-1.5 truncate text-[11px] leading-snug text-slate-400">
                      {dhakaDay(n.updatedAt) !== today && <span className="sr-only">{when(n.updatedAt, today, lang)}</span>}
                      {[
                        dhakaDay(n.updatedAt) === today ? (
                          <span key="time">{when(n.updatedAt, today, lang)}</span>
                        ) : dhakaDay(n.updatedAt).slice(0, 4) !== today.slice(0, 4) ? (
                          <span key="year" aria-hidden="true">{yearText(dhakaDay(n.updatedAt), lang)}</span>
                        ) : null,
                        n.folder && !inFolder ? (
                          <span key="folder" className="inline-flex min-w-0 items-center gap-1 font-semibold text-slate-500">
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full bg-current ${folderTone(n.folder)}`} aria-hidden="true" />
                            <span className="truncate">{n.folder}</span>
                          </span>
                        ) : null,
                        isList(n.body) ? (
                          <span key="list" className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-slate-500">
                            <ListChecks className="h-3 w-3" aria-hidden="true" />
                            {(() => {
                              const l = listTotals(n.body);
                              return t(`${bn(l.bought, lang)}/${bn(l.items, lang)} কেনা`, `${l.bought}/${l.items} bought`);
                            })()}
                          </span>
                        ) : null,
                        n.doneAt ? (
                          <span key="done" className="shrink-0 font-semibold text-emerald-700">
                            ✓ {t("হিসাবে তোলা", "Added as entries")}
                          </span>
                        ) : null,
                        n.pending && offline ? (
                          <span key="wait" className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-amber-700">
                            <CloudOff className="h-3 w-3" aria-hidden="true" /> {t("অপেক্ষায়", "Waiting")}
                          </span>
                        ) : null,
                      ]
                        .filter(Boolean)
                        .flatMap((part, i) => (i === 0 ? [part] : [<span key={`dot${i}`} aria-hidden="true">·</span>, part]))}
                    </span>
                  </span>
                  <DayTile day={dhakaDay(n.updatedAt)} today={today} lang={lang} />
                  <span className="sr-only">{t("চেপে ধরলে সরানো বা মোছা যায়", "Press and hold to move or delete")}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {/* Above the bottom nav, as the phone's notes app keeps its "New Note" / "New folder" button. */}
      {current?.kind !== "trash" && (
        <div className="pointer-events-none sticky bottom-3 z-10 mt-auto flex justify-end pt-2">
          <button
            type="button"
            onClick={() => (current === null ? setNaming({ kind: "new" }) : startNew())}
            disabled={missing}
            className="pointer-events-auto inline-flex min-h-8.5 items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 text-[13px] font-bold text-emerald-700 shadow-md shadow-slate-900/10 ring-1 ring-emerald-600/20 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            {current === null ? <FolderPlus className="h-4 w-4" aria-hidden="true" /> : <NotebookPen className="h-4 w-4" aria-hidden="true" />}
            {current === null ? t("নতুন ফোল্ডার", "New folder") : t("নতুন নোট", "New note")}
          </button>
        </div>
      )}

      <FolderColors value={colors}>
        {open && <NoteEditor key={open.id} note={open} folderNames={ready ? folderNames : null} onClose={() => setOpen(null)} onDelete={remove} />}
      {acting && (
        <NoteActions
          note={acting}
          folders={folderNames}
          onClose={() => setActing(null)}
          onMove={(f) => void move(acting, f)}
          onNewFolder={() => {
            setNaming({ kind: "move", note: acting });
            setActing(null);
          }}
          onDelete={() => {
            const n = acting;
            setActing(null);
            void remove(n);
          }}
        />
      )}

      </FolderColors>

      {holding && (
        <FolderCard
          name={holding}
          color={colorOf(holding, colors)}
          onClose={() => setHolding(null)}
          onDelete={() => {
            setHolding(null);
            dropFolder(holding);
          }}
          onRename={() => {
            setHolding(null);
            setNaming({ kind: "rename", name: holding });
          }}
          onColor={(c) => {
            setHolding(null);
            void paintFolder(holding, c);
          }}
        />
      )}

      {naming && (
        <NameFolder
          title={naming.kind === "rename" ? t("ফোল্ডারের নাম বদলান", "Rename folder") : t("নতুন ফোল্ডার", "New folder")}
          initial={naming.kind === "rename" ? naming.name : ""}
          submitLabel={naming.kind === "move" ? t("ফোল্ডার বানিয়ে সরান", "Make it and move the note") : undefined}
          onClose={() => setNaming(null)}
          onSubmit={async (name) => {
            if (naming.kind === "move") {
              setNaming(null);
              await move(naming.note, name);
              return;
            }
            if (naming.kind === "new") {
              // A folder is its notes, so a new one starts with its first note.
              setNaming(null);
              setView({ kind: "folder", name });
              startNew(name);
              return;
            }
            const res = await renameFolder(naming.name, name).catch(() => null);
            toast(res?.message ?? t(...NEED_NET));
            if (res?.ok) {
              setNaming(null);
              setView({ kind: "folder", name });
            }
          }}
        />
      )}
    </div>
  );
}

/** The note's day in a small tile: the date big, the month small; solid green for today. */
function DayTile({ day, today, lang }: { day: string; today: string; lang: Lang }) {
  const isToday = day === today;
  return (
    <span
      className={`flex h-9.5 w-9.5 shrink-0 flex-col items-center justify-center rounded-lg leading-none ${isToday ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700"}`}
      aria-hidden="true"
    >
      <span className="font-num text-[15px] font-bold">{bn(Number(day.slice(8, 10)), lang)}</span>
      <span className="mt-px text-[9px] font-bold opacity-80">{shortDate(day, lang).split(" ")[1]}</span>
    </span>
  );
}

/** The ⋯ menu on a folder: rename it, or remove it. Escape or a tap outside closes it. */
function FolderMenu({ onRename, onRemove }: { onRename: () => void; onRemove: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useBackClose(() => setOpen(false), open);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const pick = (run: () => void) => {
    setOpen(false);
    run();
  };
  const item = "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-semibold transition hover:bg-slate-50";
  return (
    <div className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        aria-label={t("ফোল্ডারের কাজ", "Folder actions")}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <div ref={box} role="menu" className="absolute right-0 top-full z-20 mt-1.5 w-48 rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-slate-900/10">
          <button type="button" role="menuitem" onClick={() => pick(onRename)} className={`${item} text-slate-800`}>
            <Pencil className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t("নাম বদলান", "Rename")}
          </button>
          <button type="button" role="menuitem" onClick={() => pick(onRemove)} className={`${item} text-rose-600 hover:bg-rose-50`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> {t("ফোল্ডার মুছুন", "Remove folder")}
          </button>
        </div>
      )}
    </div>
  );
}

function FolderRow({ icon, name, n, onOpen, onHold }: { icon: ReactNode; name: string; n: number; onOpen: () => void; onHold?: () => void }) {
  const t = useT();
  // A folder of the user's own can be pressed and held for delete, rename and colour.
  const press = useLongPress(() => onHold?.());
  return (
    <li>
      <button
        type="button"
        onClick={() => press.clicked() && onOpen()}
        {...(onHold ? press.bind(name) : {})}
        className="flex min-h-12 w-full select-none items-center gap-3 rounded-xl bg-white px-3 py-2 text-left [-webkit-touch-callout:none] ring-1 ring-slate-900/5 transition hover:ring-emerald-300 active:bg-slate-50"
      >
        <span className="flex w-7 shrink-0 justify-center" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">{name}</span>
        <span className="font-num text-sm text-slate-400">{bn(n)}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
        {onHold && <span className="sr-only">{t("চেপে ধরলে মোছা, নাম বা রঙ বদলানো যায়", "Press and hold to delete, rename or recolour")}</span>}
      </button>
    </li>
  );
}

/**
 * The card for a folder pressed and held: delete, rename and colour side by side, as in the
 * phone's notes app. Colour turns the card into the colours to pick from.
 */
function FolderCard({
  name,
  color,
  onClose,
  onDelete,
  onRename,
  onColor,
}: {
  name: string;
  color: string;
  onClose: () => void;
  onDelete: () => void;
  onRename: () => void;
  onColor: (color: string) => void;
}) {
  const t = useT();
  const [painting, setPainting] = useState(false);
  const icon = "flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-semibold transition hover:bg-slate-50";
  return (
    <FloatCard onClose={onClose} label={name}>
      {painting ? (
        <>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPainting(false)}
              aria-label={t("ফিরে যান", "Back")}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
            <p className="flex-1 pr-9 text-center text-base font-bold text-slate-900">{t("রঙ বাছুন", "Pick a colour")}</p>
          </div>
          <div
            role="radiogroup"
            aria-label={t("ফোল্ডারের রঙ", "Folder colour")}
            onKeyDown={(e) => radioKeys(e, false)}
            className="mt-3 grid grid-cols-4 justify-items-center gap-3 pb-1"
          >
            {Object.entries(FOLDER_COLORS).map(([key, tone]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={key === color}
                tabIndex={key === color ? 0 : -1}
                aria-label={t(...FOLDER_COLOR_NAMES[key])}
                onClick={() => onColor(key)}
                className={`flex h-11 w-11 items-center justify-center rounded-full ${key === color ? "ring-2 ring-slate-900" : ""}`}
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-current ${tone}`}>
                  {key === color && <Check className="h-4.5 w-4.5 text-black/70" aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="truncate px-2 text-center text-base font-bold text-slate-900">{name}</p>
          <div className="mt-2 grid grid-cols-3 gap-1">
            <button type="button" onClick={onDelete} className={`${icon} text-rose-600 hover:bg-rose-50`}>
              <Trash2 className="h-6 w-6" aria-hidden="true" />
              {t("মুছুন", "Delete")}
            </button>
            <button type="button" onClick={onRename} className={`${icon} text-slate-600`}>
              <Pencil className="h-6 w-6" aria-hidden="true" />
              {t("নাম বদলান", "Rename")}
            </button>
            <button type="button" onClick={() => setPainting(true)} className={`${icon} text-slate-600`}>
              <Folder className={`h-6 w-6 ${FOLDER_COLORS[color]}`} fill="currentColor" aria-hidden="true" />
              {t("রঙ", "Colour")}
            </button>
          </div>
        </>
      )}
    </FloatCard>
  );
}

/**
 * Press and hold on a note: after half a second its sheet opens, with a short buzz where the phone
 * can. Moving the finger (a scroll) cancels it, and the tap that ends a hold does not also open the note.
 * A right-click, or the keyboard's menu key, opens the same sheet.
 */
function useLongPress(onHold: (id: string) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const hold = (id: string) => {
    held.current = true;
    haptic("hold");
    onHold(id);
  };
  return {
    /** False once, right after a hold, so that tap does not open the note too. */
    clicked: () => {
      const ok = !held.current;
      held.current = false;
      return ok;
    },
    bind: (id: string) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        held.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        stop();
        timer.current = setTimeout(() => hold(id), 500);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (Math.abs(e.clientX - start.current.x) > 8 || Math.abs(e.clientY - start.current.y) > 8) stop();
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        stop();
        if (!held.current) hold(id);
      },
    }),
  };
}

/** The sheet for a note pressed and held: its folder as a list to pick from, and Delete at the bottom. */
function NoteActions({
  note,
  folders,
  onClose,
  onMove,
  onNewFolder,
  onDelete,
}: {
  note: Note;
  folders: string[];
  onClose: () => void;
  onMove: (folder: string) => void;
  onNewFolder: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const folderTone = useFolderTone();
  const choices = ["", ...folders];
  const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-[15px] font-semibold transition hover:bg-slate-50";
  return (
    <Sheet title={headline(note) || t("নোট", "Note")} onClose={onClose} tall={false}>
      <div className="px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1">
        <p className="px-2 pb-1 text-xs text-slate-400">
          {note.folder ? t(`এখন "${note.folder}"-এ · অন্য ফোল্ডার বাছলে সেখানে সরবে`, `In "${note.folder}" now · pick another to move it`) : t("কোনো ফোল্ডারে নেই · একটা বাছলে সেখানে সরবে", "In no folder · pick one to move it")}
        </p>
        <div role="radiogroup" aria-label={t("ফোল্ডারে সরান", "Move to folder")} onKeyDown={(e) => radioKeys(e, false)} className="max-h-[45dvh] overflow-y-auto">
          {choices.map((f) => {
            const on = note.folder === f;
            return (
              <button key={f || "-"} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onMove(f)} className={`${row} text-slate-800`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-emerald-600" : "border-slate-300"}`} aria-hidden="true">
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />}
                </span>
                {f ? (
                  <Folder className={`h-5 w-5 shrink-0 ${folderTone(f)}`} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Folder className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 truncate">{f || t("কোনো ফোল্ডার নয়", "No folder")}</span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onNewFolder} className={`${row} text-emerald-700`}>
          <span className="flex w-5 shrink-0 justify-center" aria-hidden="true">
            <FolderPlus className="h-4.5 w-4.5" />
          </span>
          <span className="w-5 shrink-0" aria-hidden="true" />
          {t("নতুন ফোল্ডার", "New folder")}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="mt-1 flex min-h-12 w-full items-center justify-center gap-2 border-t border-slate-100 text-sm font-bold text-rose-600 transition hover:bg-rose-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" /> {t("নোট মুছুন", "Delete note")}
        </button>
      </div>
    </Sheet>
  );
}

/** Naming a folder: a new one, or a new name for one (its notes move with it). */
function NameFolder({
  title,
  initial,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  initial: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const name = cleanName(value);

  return (
    <Sheet title={title} onClose={onClose} tall={false}>
      <form autoComplete="off"
        className="space-y-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name) return;
          if (name === initial) return onClose();
          setBusy(true);
          await onSubmit(name);
          setBusy(false);
        }}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          {...focusOnOpen()}
          maxLength={FOLDER_MAX}
          aria-label={t("ফোল্ডারের নাম", "Folder name")}
          placeholder={t("যেমন: ডিসেম্বর বাজার", "e.g. December groceries")}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
        />
        <button
          type="submit"
          disabled={busy || !name}
          className="min-h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
        >
          {busy ? t("সেভ হচ্ছে…", "Saving…") : submitLabel ?? (initial ? t("রাখুন", "Save") : t("ফোল্ডার বানিয়ে নোট লিখুন", "Make it and write a note"))}
        </button>
      </form>
    </Sheet>
  );
}

type Snap = { title: string; body: string };

/**
 * Writing a note, full screen as in the phone's notes app. It saves itself a moment after typing
 * stops; ← and ✓ both close it, and closing an emptied note removes it. ↶ ↷ step back and forth
 * through the typing. "হিসাবে তুলুন" hands the text to the AI chat, which turns it into entries.
 */
/** The voice button's mic: a thin outline with a rounded head, a cradle and a short stem. */
function MicGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6.5 w-6.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="2.75" width="6" height="11.5" rx="3" />
      <path d="M5.75 11.25a6.25 6.25 0 0 0 12.5 0" />
      <path d="M12 17.5v3.75" />
    </svg>
  );
}

function NoteEditor({
  note,
  folderNames,
  onClose,
  onDelete,
}: {
  note: Note;
  /** Folders to pick from; null before the folders migration has run (no folder control). */
  folderNames: string[] | null;
  onClose: () => void;
  onDelete: (n: Note) => void;
}) {
  const t = useT();
  const folderTone = useFolderTone();
  const lang = useLang();
  const { toast } = useAppUI();
  const router = useRouter();
  // Back on Android leaves the note as the arrow at the top does: saved first.
  useBackClose(() => void close());
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [folder, setFolder] = useState(note.folder);
  const [picking, setPicking] = useState(false);
  const [newFolder, setNewFolder] = useState("");
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const lastEdit = useRef(0);
  const [state, setState] = useState<"saved" | "saving" | "failed" | "offline" | null>(null);
  /** Whether the note is in the database yet (a new one is not until its first save). */
  const [exists, setExists] = useState(!!(note.title || note.body));
  const saved = useRef({ title: note.title, body: note.body, folder: note.folder, exists: !!(note.title || note.body) });
  // Saves run one after another, so an older one never lands after a newer one.
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  /** Where the cursor was in the text, so spoken words go there even after the mic took the tap. */
  const caret = useRef<number | null>(null);
  /** Where the words go while the mic listens: the cursor, or the end. Set when the mic starts. */
  const spokenAt = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const speech = useSpeech((heard) => {
    const next = addSpoken(body, heard, spokenAt.current ?? body.length);
    lastEdit.current = 0; // Each thing said is its own undo step.
    edit({ title, body: next.body.slice(0, 5000) });
    caret.current = next.caret;
    const el = textRef.current;
    if (el && el === document.activeElement) requestAnimationFrame(() => el.setSelectionRange(next.caret, next.caret));
  }, { keepGoing: true });
  // Words appear in the note as they are said; the note itself changes (one undo step) when done.
  const shown = speech.listening && speech.interim ? addSpoken(body, speech.interim, spokenAt.current ?? body.length).body.slice(0, 5000) : body;

  function startSpeaking() {
    spokenAt.current = isList(body) ? body.length : (caret.current ?? body.length);
    speech.start();
  }

  // Keeps the words being said in sight when they go at the end of a long note.
  useEffect(() => {
    if (!speech.listening || !speech.interim) return;
    const el = textRef.current;
    if (el && (spokenAt.current ?? 0) >= body.length) el.scrollTop = el.scrollHeight;
    if (isList(body) || (spokenAt.current ?? 0) >= body.length) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [speech.listening, speech.interim, body]);

  const list = isList(body);
  const empty = !title.trim() && !(list ? toText(body) : body).trim();
  const words = `${title} ${list ? toText(shown) : shown}`.trim().split(/\s+/).filter(Boolean).length;
  const money = list ? null : moneyIn(shown);
  const listSum = list ? listTotals(shown) : null;
  const stamp = new Date(note.createdAt).toLocaleString(lang === "en" ? "en-US" : "bn-BD", {
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    weekday: "short",
    timeZone: "Asia/Dhaka",
  });

  function edit(next: Snap) {
    // One undo step per burst of typing.
    if (Date.now() - lastEdit.current > UNDO_GROUP_MS) setPast((p) => [...p.slice(-49), { title, body }]);
    lastEdit.current = Date.now();
    setFuture([]);
    setTitle(next.title);
    setBody(next.body);
  }
  function undo() {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [{ title, body }, ...f]);
    setTitle(prev.title);
    setBody(prev.body);
    lastEdit.current = 0;
  }
  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, { title, body }]);
    setTitle(next.title);
    setBody(next.body);
    lastEdit.current = 0;
  }

  /**
   * Saves what is on screen: kept on this phone at once (the list shows it), and sent in the
   * background, so closing never waits on the network. Resolves to whether it is kept.
   */
  function save(): Promise<boolean> {
    const draft = { title, body, folder };
    chain.current = chain.current.then(async () => {
      if (draft.title === saved.current.title && draft.body === saved.current.body && draft.folder === saved.current.folder) return true;
      if (!draft.title.trim() && !draft.body.trim()) return true;
      await putNote("save", { ...note, ...draft, updatedAt: new Date().toISOString() });
      saved.current = { ...draft, exists: true };
      setExists(true);
      setState(navigator.onLine ? "saved" : "offline");
      void sendNote(note.id).then((res) => {
        if (res?.ok) router.refresh();
        else if (res) {
          setState("failed");
          toast(res.message);
        }
      });
      return true;
    });
    return chain.current;
  }

  useEffect(() => {
    const timer = setTimeout(() => void save(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body, folder]);

  async function close() {
    if (empty) {
      if (saved.current.exists) {
        takeNote(note.id);
        void deleteNote(note.id, true).catch(() => putNote("delete", note));
      }
    } else if (!(await save())) return; // Kept open, so the text is not lost.
    onClose();
  }

  async function toEntries() {
    if (!(await save())) return;
    // The AI chat needs the internet; the note stays saved on the phone meanwhile.
    if (!navigator.onLine) return toast(t(...NEED_NET));
    // Marked once the note itself is in, in the background: the chat opens at once.
    void sendNote(note.id)
      .then(() => markNoteDone(note.id))
      .catch(() => null);
    // A list goes in as one entry for what was bought; a plain note as it is written.
    const text = (list ? listForChat(title, body, lang) : [title.trim(), body.trim()].filter(Boolean).join("\n")).slice(0, CHAT_MAX);
    onClose();
    router.push(`/chat?text=${encodeURIComponent(text)}`);
  }

  /** Sends the note on with the phone's share menu (WhatsApp, Messenger…), or copies it. */
  async function share() {
    const lines = body.split("\n").map(readable);
    if (listSum && listSum.total) {
      lines.push("", t(`মোট ${taka(listSum.total, lang)}`, `Total ${taka(listSum.total, lang)}`));
    }
    const text = [title.trim(), lines.join("\n").trim()].filter(Boolean).join("\n\n");
    if (navigator.share) {
      try {
        await navigator.share({ title: title.trim() || undefined, text });
      } catch {
        // Closed the share menu: nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(t("নোট কপি হয়েছে, যেখানে চান পেস্ট করুন", "Note copied: paste it wherever you like"));
    } catch {
      toast(t("এই ব্রাউজারে শেয়ার করা যায় না", "This browser can't share"));
    }
  }

  const status =
    state === "saving" ? t("সেভ হচ্ছে…", "Saving…") : state === "saved" ? t("সেভ হয়েছে", "Saved") : state === "offline" ? t("ফোনে রাখা হলো, নেট এলে যাবে", "Kept on this phone; sent once online") : state === "failed" ? t("সেভ হয়নি", "Not saved") : "";
  const topBtn = "flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={exists ? t("নোট", "Note") : t("নতুন নোট", "New note")}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        void close();
      }}
      className="absolute inset-0 z-50 flex animate-fade flex-col bg-white"
    >
      <div className="flex items-center gap-1 px-2 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" onClick={() => void close()} aria-label={t("ফিরে যান", "Back")} className={topBtn}>
          <ArrowLeft className="h-5.5 w-5.5" aria-hidden="true" />
        </button>
        <span className="flex-1 text-center text-[11px] text-slate-400" aria-live="polite">
          {status}
        </span>
        <button type="button" onClick={undo} disabled={past.length === 0} aria-label={t("আগের অবস্থায়", "Undo")} className={topBtn}>
          <Undo2 className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" onClick={redo} disabled={future.length === 0} aria-label={t("আবার করুন", "Redo")} className={topBtn}>
          <Redo2 className="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => void close()} aria-label={t("রাখুন", "Done")} className={`${topBtn} text-emerald-700`}>
          <Check className="h-5.5 w-5.5" aria-hidden="true" />
        </button>
      </div>

      {/* Room at the bottom so the mic button never sits on the last line. */}
      <div ref={scrollRef} className={`no-scrollbar flex flex-1 flex-col overflow-y-auto px-5 ${speech.supported ? "pb-20" : "pb-3"}`}>
        <input
          value={title}
          onChange={(e) => edit({ title: e.target.value, body })}
          maxLength={120}
          aria-label={t("শিরোনাম", "Title")}
          placeholder={t("শিরোনাম", "Title")}
          className="w-full bg-transparent pt-2 text-2xl font-bold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
        />
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
          <span>{stamp}</span>
          <span aria-hidden="true">|</span>
          <span>{t(`${bn(words)} শব্দ`, `${words} ${words === 1 ? "word" : "words"}`)}</span>
          {folderNames && folder && (
            <>
              <span aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
                <Folder className={`h-3.5 w-3.5 ${folderTone(folder)}`} fill="currentColor" aria-hidden="true" /> {folder}
              </span>
            </>
          )}
        </p>

        {folderNames && picking && (
          <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 p-2.5">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("ফোল্ডার বাছুন", "Pick a folder")}>
              {["", ...new Set([...folderNames, ...(folder ? [folder] : [])])].map((f) => (
                <button
                  key={f || "-"}
                  type="button"
                  aria-pressed={folder === f}
                  onClick={() => {
                    setFolder(f);
                    setPicking(false);
                  }}
                  className={`inline-flex min-h-8 max-w-full items-center gap-1 truncate rounded-full px-3 text-xs font-bold ring-1 transition ${
                    folder === f ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-200 hover:ring-emerald-300"
                  }`}
                >
                  {f && <Folder className={`h-3.5 w-3.5 shrink-0 ${folder === f ? "" : folderTone(f)}`} fill="currentColor" aria-hidden="true" />}
                  {f || t("কোনো ফোল্ডার নয়", "No folder")}
                </button>
              ))}
            </div>
            <form autoComplete="off"
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = cleanName(newFolder);
                if (!name) return;
                setFolder(name);
                setNewFolder("");
                setPicking(false);
              }}
            >
              <input
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value)}
                maxLength={FOLDER_MAX}
                aria-label={t("নতুন ফোল্ডারের নাম", "New folder name")}
                placeholder={t("নতুন ফোল্ডার, যেমন: বাজার", "New folder, e.g. Groceries")}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
              />
              <button
                type="submit"
                disabled={!newFolder.trim()}
                aria-label={t("ফোল্ডার যোগ করুন", "Add folder")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white disabled:opacity-40"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}

        {list ? (
          <ListEditor body={shown} onChange={(next) => !speech.listening && edit({ title, body: next.slice(0, 5000) })} />
        ) : (
          <>
            <textarea
              value={shown}
              readOnly={speech.listening}
              onChange={(e) => edit({ title, body: e.target.value })}
              onSelect={(e) => (caret.current = e.currentTarget.selectionStart)}
              ref={(el) => {
                textRef.current = el;
                if (!note.title && !note.body) focusField(el);
              }}
              data-autofocus={!note.title && !note.body ? "" : undefined}
              maxLength={5000}
              aria-label={t("নোট", "Note")}
              placeholder={t("লিখুন… যেমন: শনিবার বাজার ৪৯০ টাকা, রিকশা ৬০", "Write… e.g. Saturday groceries 490, rickshaw 60")}
              className="mt-4 min-h-48 w-full flex-1 resize-none bg-transparent text-base leading-relaxed text-slate-800 placeholder:text-slate-300 focus:outline-hidden"
            />
            {/* The money the note mentions, added up as it is typed. */}
            {money && money.count > 0 && (
              <p className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600" aria-live="polite">
                <span>{t(`এই নোটে ${bn(money.count, lang)}টি টাকার অঙ্ক`, `${money.count} ${money.count === 1 ? "amount" : "amounts"} in this note`)}</span>
                <span className="font-num text-sm font-extrabold text-slate-900">{t("মোট", "Total")} {taka(money.total, lang)}</span>
              </p>
            )}
          </>
        )}
        {note.doneAt && (
          <p className="mt-2 flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> {t("এই নোট থেকে হিসাব তোলা হয়েছে", "Entries were made from this note")}
          </p>
        )}
      </div>

      {/* Speaking instead of typing: a round mic above the bottom row, and while it listens, what it hears. */}
      {speech.supported && (
        <div className="relative">
          {speech.listening ? (
            <div
              role="status"
              className="absolute inset-x-3 bottom-full mb-2 flex animate-pop items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 pl-3 shadow-lg"
            >
              <span className="relative flex h-3 w-3 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500" />
              </span>
              <p className="min-w-0 flex-1 text-sm text-slate-700">
                {speech.interim ? t("নোটে লেখা হচ্ছে… শেষ হলে ✓ চাপুন", "Writing into the note… tap ✓ when done") : t("বলুন, শুনছি…", "Speak, I'm listening…")}
              </p>
              <button
                type="button"
                onClick={speech.cancel}
                aria-label={t("বাদ দিন", "Cancel")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={speech.stop}
                aria-label={t("লেখা শেষ, নোটে বসান", "Done, put it in the note")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : speech.error ? (
            <div role="alert" className="absolute inset-x-3 bottom-full mb-2 flex items-center gap-2 rounded-2xl bg-rose-50 p-2 pl-3 text-sm text-rose-700">
              <p className="min-w-0 flex-1">{speech.error}</p>
              <button
                type="button"
                onClick={speech.clearError}
                aria-label={t("বন্ধ করুন", "Close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-rose-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              // Keeps the cursor (and keyboard) in the text, so the words land where it was.
              onPointerDown={(e) => e.preventDefault()}
              onClick={startSpeaking}
              aria-label={list ? t("মুখে বলে আইটেম যোগ করুন", "Say an item to add") : t("মুখে বলে লিখুন", "Speak to write")}
              className="absolute bottom-full right-4 mb-3 flex h-13 w-13 items-center justify-center rounded-full bg-[#2c2c2e]/90 text-white shadow-lg ring-1 ring-white/15 backdrop-blur transition hover:bg-[#3a3a3c] active:scale-95"
            >
              <MicGlyph />
            </button>
          )}
        </div>
      )}

      {/* A slim row of icons, like the phone's notes app: folder on the left, Add as entries in the middle, delete on the right. */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1.5">
        {folderNames ? (
          <button
            type="button"
            aria-expanded={picking}
            onClick={() => setPicking((v) => !v)}
            aria-label={t("ফোল্ডার", "Folder")}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
              picking || folder ? "bg-yellow-50 text-yellow-700" : "text-emerald-700 hover:bg-slate-50"
            }`}
          >
            {folder ? <Folder className="h-5 w-5" fill="currentColor" aria-hidden="true" /> : <FolderOpen className="h-5 w-5" aria-hidden="true" />}
          </button>
        ) : (
          <span className="h-11 w-11 shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => edit({ title, body: list ? toText(body) : toList(body) })}
          aria-pressed={list}
          aria-label={list ? t("সাধারণ লেখায় ফিরুন", "Back to plain text") : t("বাজারের তালিকা বানান", "Make a shopping list")}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${list ? "bg-emerald-50 text-emerald-700" : "text-emerald-700 hover:bg-slate-50"}`}
        >
          {list ? <TextAlignStart className="h-5 w-5" aria-hidden="true" /> : <ListChecks className="h-5 w-5" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={() => void toEntries()}
          disabled={empty}
          className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full bg-violet-50 px-3.5 text-sm font-bold text-violet-700 transition hover:bg-violet-100 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {list
              ? listSum?.bought
                ? t("কেনাগুলো খরচে তুলুন", "Add what I bought")
                : t("তালিকা খরচে তুলুন", "Add the list")
              : note.doneAt
                ? t("আবার হিসাবে তুলুন", "Add as entries again")
                : t("হিসাবে তুলুন", "Add as entries")}
          </span>
        </button>
        <button
          type="button"
          onClick={() => void share()}
          disabled={empty}
          aria-label={t("শেয়ার করুন", "Share")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <Share2 className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onDelete({ ...note, title, body, folder })}
          disabled={!exists}
          aria-label={t("নোট মুছুন", "Delete note")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"
        >
          <Trash2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function NotesClient(props: import("react").ComponentProps<typeof NotesView>) {
  useRememberScreen("notes", props);
  return <NotesView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function NotesRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="notes" fallback={children} view={(props: import("react").ComponentProps<typeof NotesView>) => <NotesView {...props} />} />;
}
