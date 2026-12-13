"use client";

import { ArrowLeft, Check, NotebookPen, Search, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { shortDate } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { deleteNote, markNoteDone, restoreNote, saveNote } from "./actions";

export interface Note {
  id: string;
  title: string;
  body: string;
  /** When the note was last sent to the AI chat to become entries. */
  doneAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Text the AI chat takes from one message. */
const CHAT_MAX = 1000;
/** Pause in typing before the note is saved. */
const SAVE_AFTER_MS = 700;

const dhakaDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

/** "২:৫৭ AM" for today, "১২ ডিসে" before; as the phone's notes app shows it. */
function when(iso: string, today: string, lang: Lang) {
  const day = dhakaDay(iso);
  if (day === today) {
    return new Date(iso).toLocaleTimeString(lang === "en" ? "en-US" : "bn-BD", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" });
  }
  return shortDate(day, lang) + (day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`);
}

/** What a card shows: the title, or the first line of the text. */
const headline = (n: Pick<Note, "title" | "body">) => n.title.trim() || n.body.trim().split("\n")[0] || "";

export default function NotesClient({ notes, missing, today }: { notes: Note[]; missing: boolean; today: string }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Note | null>(null);

  const q = query.trim().toLowerCase();
  const shown = q ? notes.filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(q)) : notes;

  function startNew() {
    const now = new Date().toISOString();
    setOpen({ id: crypto.randomUUID(), title: "", body: "", doneAt: null, createdAt: now, updatedAt: now });
  }

  async function remove(n: Note) {
    setOpen(null);
    const res = await deleteNote(n.id);
    toast(
      res.message,
      res.ok
        ? {
            label: t("ফেরান", "Undo"),
            run: async () => toast((await restoreNote(n)).message),
          }
        : undefined,
    );
  }

  return (
    <div className="space-y-3.5 px-4 pb-28 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("নোট", "Notes")}</h2>
        <p className="text-xs text-slate-500">{t("যা মনে আসে লিখে রাখুন, পরে এক চাপে হিসাবে তুলুন", "Jot things down, then turn them into entries with one tap")}</p>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {notes.length > 0 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("নোট খুঁজুন", "Search notes")}
            placeholder={t("নোট খুঁজুন", "Search notes")}
            className="w-full rounded-xl border border-slate-200/90 bg-white py-2.5 pl-9 pr-3 text-sm transition focus:border-emerald-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>
      )}

      {notes.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <NotebookPen className="mx-auto h-8 w-8 text-yellow-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-bold text-slate-800">{t("এখনো কোনো নোট নেই", "No notes yet")}</p>
          <p className="mt-1 text-xs text-slate-500">{t("যেমন: \"শনিবার বাজার ৪৯০ টাকা\"", "For example: \"Saturday groceries 490 taka\"")}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center text-xs text-slate-400">{t("এই কথা দিয়ে কোনো নোট নেই।", "No note has these words.")}</p>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => setOpen(n)}
                className="relative flex w-full flex-col items-start overflow-hidden rounded-2xl bg-white py-3 pl-4 pr-3.5 text-left ring-1 ring-slate-900/6 transition hover:ring-emerald-300"
              >
                <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${n.doneAt ? "bg-emerald-400" : "bg-slate-200"}`} aria-hidden="true" />
                <span className="line-clamp-2 w-full text-[15px] font-bold leading-snug text-slate-900">{headline(n)}</span>
                {n.title.trim() && n.body.trim() && <span className="mt-0.5 line-clamp-1 w-full text-xs text-slate-500">{n.body.trim().split("\n")[0]}</span>}
                <span className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
                  {when(n.updatedAt, today, lang)}
                  {n.doneAt && (
                    <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                      <Check className="h-3 w-3" aria-hidden="true" /> {t("হিসাবে তোলা", "Added as entries")}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Above the bottom nav, as the phone's notes app keeps its "New Note" button. */}
      <div className="pointer-events-none sticky bottom-3 z-10 flex justify-center">
        <button
          type="button"
          onClick={startNew}
          disabled={missing}
          className="pointer-events-auto inline-flex min-h-12 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-700/25 transition hover:bg-emerald-700 disabled:opacity-50"
        >
          <NotebookPen className="h-4.5 w-4.5" aria-hidden="true" />
          {t("নতুন নোট", "New note")}
        </button>
      </div>

      {open && <NoteEditor key={open.id} note={open} onClose={() => setOpen(null)} onDelete={remove} />}
    </div>
  );
}

/**
 * Writing a note. It saves itself a moment after typing stops, so there is no save button;
 * closing an emptied note removes it. "হিসাবে তুলুন" hands the text to the AI chat, which
 * turns it into entries to confirm.
 */
function NoteEditor({ note, onClose, onDelete }: { note: Note; onClose: () => void; onDelete: (n: Note) => void }) {
  const t = useT();
  const { toast } = useAppUI();
  const router = useRouter();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [state, setState] = useState<"saved" | "saving" | "failed" | null>(null);
  /** Whether the note is in the database yet (a new one is not until its first save). */
  const [exists, setExists] = useState(!!(note.title || note.body));
  const saved = useRef({ title: note.title, body: note.body, exists: !!(note.title || note.body) });
  // Saves run one after another, so an older one never lands after a newer one.
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));

  const empty = !title.trim() && !body.trim();

  /** Saves what is on screen; resolves to whether the note is now saved as shown. */
  function save(): Promise<boolean> {
    const draft = { title, body };
    chain.current = chain.current.then(async () => {
      if (draft.title === saved.current.title && draft.body === saved.current.body) return true;
      if (!draft.title.trim() && !draft.body.trim()) return true;
      setState("saving");
      const res = await saveNote({ id: note.id, ...draft }).catch(() => null);
      if (res?.ok) {
        saved.current = { ...draft, exists: true };
        setExists(true);
        setState("saved");
        return true;
      }
      setState("failed");
      toast(res?.message ?? t("সেভ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't save. Check the internet and try again."));
      return false;
    });
    return chain.current;
  }

  useEffect(() => {
    const timer = setTimeout(() => void save(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body]);

  async function close() {
    if (empty) {
      if (saved.current.exists) await deleteNote(note.id, true);
    } else if (!(await save())) return; // Kept open, so the text is not lost.
    onClose();
  }

  async function toEntries() {
    if (!(await save())) return;
    await markNoteDone(note.id);
    const text = [title.trim(), body.trim()].filter(Boolean).join("\n").slice(0, CHAT_MAX);
    onClose();
    router.push(`/chat?text=${encodeURIComponent(text)}`);
  }

  const status =
    state === "saving" ? t("সেভ হচ্ছে…", "Saving…") : state === "saved" ? t("সেভ হয়েছে", "Saved") : state === "failed" ? t("সেভ হয়নি", "Not saved") : "";

  return (
    <Sheet title={exists ? t("নোট", "Note") : t("নতুন নোট", "New note")} onClose={() => void close()}>
      <div className="space-y-2 px-5 pb-3 pt-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          aria-label={t("শিরোনাম", "Title")}
          placeholder={t("শিরোনাম", "Title")}
          className="w-full bg-transparent text-lg font-bold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          autoFocus={!note.title && !note.body}
          maxLength={5000}
          rows={9}
          aria-label={t("নোট", "Note")}
          placeholder={t("লিখুন… যেমন: শনিবার বাজার ৪৯০ টাকা, রিকশা ৬০", "Write… e.g. Saturday groceries 490, rickshaw 60")}
          className="min-h-48 w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-800 placeholder:text-slate-300 focus:outline-hidden"
        />
        <p className="h-4 text-right text-[11px] text-slate-400" aria-live="polite">
          {status}
        </p>
        {note.doneAt && (
          <p className="flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> {t("এই নোট থেকে হিসাব তোলা হয়েছে", "Entries were made from this note")}
          </p>
        )}
      </div>
      <div className="sticky bottom-0 flex gap-2 border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          onClick={() => onDelete({ ...note, title, body })}
          disabled={!exists}
          aria-label={t("নোট মুছুন", "Delete note")}
          className="flex min-h-11 w-11 items-center justify-center rounded-xl text-rose-600 ring-1 ring-slate-200 transition hover:bg-rose-50 disabled:opacity-40"
        >
          <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => void toEntries()}
          disabled={empty}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-sm font-bold text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {note.doneAt ? t("আবার হিসাবে তুলুন", "Add as entries again") : t("হিসাবে তুলুন", "Add as entries")}
        </button>
      </div>
    </Sheet>
  );
}
