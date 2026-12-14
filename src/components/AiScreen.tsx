"use client";

import { ArrowLeft, ArrowUp, BotMessageSquare, Camera, Keyboard, Mic, MoreVertical, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useT } from "@/components/LangProvider";
import { focusOnOpen } from "@/lib/focus";
import { useBackClose } from "@/lib/use-back-close";

export interface MenuItem {
  label: string;
  onSelect?: () => void;
  href?: string;
  danger?: boolean;
}

/** Frame of the AI screens: back button, content, and the voice/text controls. */
export function AiScreen({
  dateLine,
  title,
  menu = [],
  back: backProp,
  listening,
  aside,
  children,
  controls,
}: {
  dateLine: string;
  title: string;
  menu?: MenuItem[];
  /** Where the ← button goes. */
  back?: { href: string; label: string };
  listening: boolean;
  /** Shown in the header, before the ⋮ menu. */
  aside?: ReactNode;
  children: ReactNode;
  controls: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useBackClose(() => setOpen(false), open);
  const back = backProp ?? { href: "/", label: t("হোম", "Home") };

  return (
    <section aria-label={title} className={`flex h-full flex-col bg-ai pt-[env(safe-area-inset-top)] text-ai-ink ${listening ? "listening" : ""}`}>
      <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-4">
        <Link href={back.href} aria-label={t(`ফিরে যান: ${back.label}`, `Back to ${back.label}`)} className="round-btn h-11! w-11! shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] leading-tight text-[#5B6B63]">{dateLine}</p>
          <h2 className="truncate text-[19px] font-bold leading-tight">{title}</h2>
        </div>
        {aside}
        {menu.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={t("আরও অপশন", "More options")}
              aria-expanded={open}
              aria-haspopup="menu"
              className="round-btn h-11! w-11!"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
            {open && (
              <>
                <button type="button" aria-label={t("মেনু বন্ধ করুন", "Close menu")} onClick={() => setOpen(false)} className="fixed inset-0 z-10 cursor-default" />
                <div role="menu" className="absolute right-0 top-12 z-20 w-52 rounded-2xl border border-[#DDE3DB] bg-white p-1.5 text-sm shadow-xl">
                  {menu.map((m) =>
                    m.href ? (
                      <Link key={m.label} role="menuitem" href={m.href} onClick={() => setOpen(false)} className="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-slate-100">
                        {m.label}
                      </Link>
                    ) : (
                      <button
                        key={m.label}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpen(false);
                          m.onSelect?.();
                        }}
                        className={`w-full rounded-xl px-3 py-2.5 text-left hover:bg-slate-100 ${m.danger ? "text-rose-600" : ""}`}
                      >
                        {m.label}
                      </button>
                    ),
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {children}

      <div className="shrink-0 px-6 pb-6 pt-2">{controls}</div>
    </section>
  );
}

export function Wave({ small = false }: { small?: boolean }) {
  return (
    <div className={`wave ${small ? "h-5! shrink-0 pb-1" : ""}`} aria-hidden="true">
      {[40, 70, 100, 60, 85, 45, 65].map((h, i) => (
        <i key={i} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

/**
 * Keyboard / big mic / view-switch row, or the text box when writing.
 * The mic works both ways: hold it while speaking and let go to send, or tap to start
 * and tap again to send.
 */
export function AiControls({
  listening,
  supported,
  disabled,
  onMicStart,
  onMicStop,
  onSend,
  side,
  onWrite,
  startWriting = false,
  placeholder: placeholderProp,
  initialDraft = "",
  micStartsListening = false,
  onPhoto,
}: {
  listening: boolean;
  supported: boolean;
  disabled: boolean;
  onMicStart: () => void;
  onMicStop: () => void;
  onSend: (text: string) => void;
  side: { label: string; icon: LucideIcon; onClick: () => void };
  /** When set, the "লিখুন" button calls this (e.g. opens the chat) instead of showing a text box. */
  onWrite?: () => void;
  /** Open with the text box showing. */
  startWriting?: boolean;
  placeholder?: string;
  /** Text already in the box when it opens. */
  initialDraft?: string;
  /** In the text box, the mic button starts listening instead of switching to the big mic. */
  micStartsListening?: boolean;
  /** When set, a camera button beside the text box: read entries from a receipt photo. */
  onPhoto?: () => void;
}) {
  const t = useT();
  const placeholder = placeholderProp ?? t("লিখুন: দুপুরে ভাত ১২০ টাকা", "Type: Lunch 120");
  const [writingChosen, setWriting] = useState(startWriting);
  // Without speech support the text box is the only way in.
  const writing = writingChosen || !supported;
  const [draft, setDraft] = useState(initialDraft);
  const downAt = useRef(0);
  const startedNow = useRef(false);
  const SideIcon = side.icon;

  function send() {
    const text = draft.trim();
    if (!text || disabled) return;
    setDraft("");
    onSend(text);
  }

  if (writing) {
    return (
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex items-end gap-2"
      >
        {supported && (
          <button
            type="button"
            disabled={micStartsListening && disabled}
            onClick={() => (micStartsListening ? onMicStart() : setWriting(false))}
            aria-label={micStartsListening ? t("বলে লিখুন", "Speak instead") : t("মাইকে ফিরে যান", "Back to mic")}
            className="round-btn h-11! w-11! shrink-0 disabled:opacity-60"
          >
            <Mic className="h-5 w-5" />
          </button>
        )}
        {onPhoto && (
          <button
            type="button"
            disabled={disabled}
            onClick={onPhoto}
            aria-label={t("রসিদের ছবি থেকে হিসাব", "Add from a receipt photo")}
            className="round-btn h-11! w-11! shrink-0 disabled:opacity-60"
          >
            <Camera className="h-5 w-5" />
          </button>
        )}
        <label htmlFor="aiInput" className="sr-only">
          {t("বার্তা লিখুন", "Type a message")}
        </label>
        <textarea
          id="aiInput"
          rows={1}
          {...focusOnOpen()}
          value={draft}
          maxLength={500}
          // Enter sends here, so the keyboard's key says so.
          enterKeyHint="send"
          onChange={(e) => {
            setDraft(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 112)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={placeholder}
          className="max-h-28 flex-1 resize-none rounded-3xl border border-[#DDE3DB] bg-white px-4 py-3 text-[15px] focus:border-[#12805A] focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          aria-label={t("পাঠান", "Send")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#12805A] text-white hover:bg-[#0E6B4B] disabled:bg-slate-300"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      </form>
    );
  }

  return (
    <div className="grid grid-cols-3 items-end">
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => (onWrite ? onWrite() : setWriting(true))}
          aria-label={onWrite ? t("AI চ্যাটে লিখুন", "Type in AI chat") : t("লিখে জানান", "Type instead")}
          className="round-btn"
        >
          {onWrite ? <BotMessageSquare className="h-5 w-5" /> : <Keyboard className="h-5 w-5" />}
        </button>
        <span className="text-[13px] font-medium">{onWrite ? t("AI চ্যাট", "AI chat") : t("লিখুন", "Type")}</span>
      </div>

      <div className="flex flex-col items-center gap-2">
        <div className="mic-ring flex h-29.5 w-29.5 items-center justify-center rounded-full">
          <button
            type="button"
            disabled={disabled}
            aria-label={
              listening
                ? t("থামিয়ে পাঠান", "Stop and send")
                : t("চেপে ধরে বলুন, ছেড়ে দিলে পাঠাবে", "Hold to speak, release to send")
            }
            aria-pressed={listening}
            onPointerDown={(e) => {
              if (e.button !== 0 || disabled) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              downAt.current = Date.now();
              startedNow.current = !listening;
              if (listening) onMicStop();
              else onMicStart();
            }}
            onPointerUp={() => {
              // Held down while speaking: letting go sends. A quick tap keeps listening.
              if (startedNow.current && Date.now() - downAt.current > 400) onMicStop();
              startedNow.current = false;
            }}
            onPointerCancel={() => startedNow.current && onMicStop()}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              // Keyboard (Enter/Space): press to start, press again to send.
              if (e.detail === 0) (listening ? onMicStop : onMicStart)();
            }}
            className="mic-btn flex h-23.5 w-23.5 items-center justify-center rounded-full bg-[#12805A] text-white shadow-lg shadow-emerald-900/20 disabled:opacity-60"
          >
            <Mic className="h-8 w-8" />
          </button>
        </div>
        <span className="whitespace-nowrap text-[13px] font-semibold text-[#12805A]">
          {listening ? t("ছেড়ে দিলে পাঠাবে", "Release to send") : t("চেপে ধরে বলুন", "Hold to speak")}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button type="button" onClick={side.onClick} aria-label={side.label} className="round-btn">
          <SideIcon className="h-5 w-5" />
        </button>
        <span className="text-[13px] font-medium">{side.label}</span>
      </div>
    </div>
  );
}

/**
 * Shown in place of the text box while the mic is listening: what has been heard so far,
 * the wave, and Cancel / stop-and-send / Type.
 */
export function VoicePanel({
  heard,
  onStop,
  onCancel,
  onType,
}: {
  heard: string;
  onStop: () => void;
  onCancel: () => void;
  /** Stop listening and carry on in the text box, with what was heard in it. */
  onType: () => void;
}) {
  const t = useT();
  return (
    <div
      role="region"
      aria-label={t("শুনছি", "Listening")}
      className="flex animate-pop flex-col items-center gap-3 rounded-[28px] bg-white px-4 pb-5 pt-4 shadow-[0_8px_30px_rgba(15,23,42,0.08)]"
    >
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#12805A]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" aria-hidden="true" />
        {t("শুনছি", "Listening")}
      </p>
      <p aria-live="polite" className="min-h-7 w-full wrap-break-word text-center text-xl font-semibold leading-7 text-slate-900">
        {heard || <span className="text-slate-400">{t("বলুন, কী খরচ করলেন…", "Say what you spent…")}</span>}
      </p>
      <Wave />
      <div className="flex w-full items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 min-w-19 rounded-full border border-[#DDE3DB] bg-white px-3 text-[13px] font-semibold text-rose-700 hover:bg-rose-50"
        >
          {t("বাতিল", "Cancel")}
        </button>
        <div className="mic-ring flex h-24 w-24 items-center justify-center rounded-full">
          <button
            type="button"
            onClick={onStop}
            aria-label={t("থামিয়ে পাঠান", "Stop and send")}
            className="mic-btn flex h-20 w-20 items-center justify-center rounded-full bg-[#12805A] text-white shadow-lg shadow-emerald-900/20"
          >
            <Mic className="h-8 w-8" />
          </button>
        </div>
        <button
          type="button"
          onClick={onType}
          aria-label={t("লিখে জানান", "Type instead")}
          className="flex min-h-11 min-w-19 items-center justify-center gap-1 rounded-full border border-[#DDE3DB] bg-white px-3 text-[13px] font-semibold text-slate-900 hover:bg-slate-50"
        >
          <Keyboard className="h-4 w-4" />
          {t("লিখুন", "Type")}
        </button>
      </div>
      <p className="text-xs text-[#5B6B63]">{t("পাঠাতে মাইকে আবার চাপুন", "Tap the mic again to send")}</p>
    </div>
  );
}
