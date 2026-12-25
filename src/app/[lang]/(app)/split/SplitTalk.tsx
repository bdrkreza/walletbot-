"use client";

import LineInput from "@/components/LineInput";
import { Mic, RotateCcw, Send, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { bn, money } from "@/lib/format";
import { ME, MAX_PEOPLE, shares } from "@/lib/split-bill";
import { readBill, readNames, readPayer, readTweak, type TalkPayer } from "@/lib/split-talk";
import { useSpeech } from "@/lib/useSpeech";

/** What the talk worked out: it only fills the form, which the user then checks and saves. */
export interface TalkResult {
  total: number;
  title: string;
  names: string[];
  meIn: boolean;
  payer: TalkPayer;
  /** Ratio by person (the user as ME); empty when shared equally. */
  weights: Record<string, number>;
}

type Msg = { me: boolean; text: string };

/**
 * The split as a talk: the app asks for the bill, the people and who paid, one at a time;
 * the user types or says each answer. At the end the shares, with a few quick changes
 * ("সুমি দ্বিগুণ"), and a button that fills the form with it.
 */
export default function SplitTalk({ onDone, onClose }: { onDone: (r: TalkResult) => void; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const ask = [
    t("কত টাকার বিল, কিসের? যেমন: রাতের খাবার ১২৫০", "How much was the bill, and for what? e.g. Dinner 1250"),
    t("কে কে ছিলেন? নামগুলো বলুন বা লিখুন। আপনি না থাকলে বলুন “আমি ছাড়া”।", "Who was there? Say or type the names. If you weren't, say “without me”."),
    t("বিল কে দিল?", "Who paid the bill?"),
  ];
  const [stage, setStage] = useState(0);
  const [msgs, setMsgs] = useState<Msg[]>([{ me: false, text: ask[0] }]);
  const [draft, setDraft] = useState("");
  const [bill, setBill] = useState({ total: 0, title: "" });
  const [names, setNames] = useState<string[]>([]);
  const [meIn, setMeIn] = useState(true);
  const [payer, setPayer] = useState<TalkPayer>({ kind: "me" });
  const [weights, setWeights] = useState<Record<string, number>>({});
  const end = useRef<HTMLDivElement>(null);
  const speech = useSpeech((heard) => say(heard));

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [msgs, stage]);

  const label = (k: string) => (k === ME ? t("আমি", "Me") : k);
  const keys = [...(meIn ? [ME] : []), ...names];
  const ratio = keys.some((k) => (weights[k] ?? 1) !== 1);
  const parts = shares({ mode: ratio ? "ratio" : "equal", total: bill.total, keys, weights: keys.map((k) => weights[k] ?? 1) });
  const shareOf = (k: string) => parts[keys.indexOf(k)] ?? 0;
  const othersOwe = keys.filter((k) => k !== ME).reduce((a, k) => a + shareOf(k), 0);

  function say(raw: string) {
    const text = raw.trim();
    if (!text) return;
    setDraft("");
    const reply = (r: string) => setMsgs((m) => [...m, { me: true, text }, { me: false, text: r }]);
    if (stage === 0) {
      const b = readBill(text);
      if (!b) return reply(t("টাকার অঙ্কটা ধরতে পারিনি। আবার বলুন, যেমন: রাতের খাবার ১২৫০", "I couldn't find the amount. Try again, e.g. Dinner 1250"));
      setBill(b);
      setStage(1);
      return reply(ask[1]);
    }
    if (stage === 1) {
      const r = readNames(text);
      if (!r.names.length) return reply(t("অন্তত একজনের নাম দিন।", "Give at least one name."));
      setNames(r.names.slice(0, MAX_PEOPLE));
      setMeIn(r.meIn);
      setStage(2);
      return reply(ask[2]);
    }
    if (stage === 2) {
      const p = readPayer(text, names);
      if (!p) return reply(t("বুঝিনি। বলুন: আমি, একজনের নাম, বা কয়েকজন মিলে।", "I didn't get that. Say: me, a name, or several."));
      setPayer(p);
      setStage(3);
      return reply(
        p.kind === "many"
          ? t("কে কত দিয়েছেন, ফর্মের “কে দিল”-তে লিখে দেবেন। ভাগ বদলাতে বলুন, যেমন: সুমি দ্বিগুণ", "Write what each paid under “Paid by” on the form. To change the parts, say e.g. Sumi double")
          : t("এই নিন হিসাব। ভাগ বদলাতে বলুন, যেমন: সুমি দ্বিগুণ, রাফি অর্ধেক, বা সমান", "Here it is. To change the parts, say e.g. Sumi double, Rafi half, or equal"),
      );
    }
    const tw = readTweak(text, names);
    if (!tw) return reply(t("বুঝিনি। বলুন: [নাম] দ্বিগুণ, [নাম] অর্ধেক, বা সমান।", "I didn't get that. Say: [name] double, [name] half, or equal."));
    if (tw.kind === "equal") {
      setWeights({});
      return reply(t("সমান ভাগ করলাম।", "Shared equally."));
    }
    const who = tw.who ?? ME;
    if (!keys.includes(who)) return reply(t("আপনি তো এই ভাগে নেই।", "You aren't in this split."));
    setWeights((w) => ({ ...w, [who]: tw.by }));
    const how = tw.by === 2 ? t("দ্বিগুণ", "double") : tw.by === 3 ? t("তিনগুণ", "triple") : t("অর্ধেক", "half");
    reply(t(`${label(who)}-এর ভাগ ${how} করলাম।`, `Made ${label(who)}'s part ${how}.`));
  }

  function restart() {
    speech.cancel();
    setStage(0);
    setMsgs([{ me: false, text: ask[0] }]);
    setBill({ total: 0, title: "" });
    setNames([]);
    setMeIn(true);
    setPayer({ kind: "me" });
    setWeights({});
  }

  const quick: string[] =
    stage === 2
      ? [t("আমি", "Me"), ...names, t("কয়েকজন মিলে", "Several")]
      : stage === 3 && names.length
        ? [t(`${names[0]} দ্বিগুণ`, `${names[0]} double`), t(`${names[0]} অর্ধেক`, `${names[0]} half`), ...(ratio ? [t("সমান", "Equal")] : [])]
        : [];
  const payerName = payer.kind === "one" ? payer.name : payer.kind === "me" ? ME : null;

  return (
    <Sheet title={t("কথা বলে ভাগ", "Split by talking")} onClose={onClose}>
      <div className="space-y-2 px-5 pb-3 pt-2">
        {msgs.map((m, i) => (
          <p
            key={i}
            className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.me ? "ml-auto rounded-br-md bg-emerald-600 text-white" : "rounded-bl-md bg-slate-100 text-slate-800"}`}
          >
            {m.text}
          </p>
        ))}

        {stage === 3 && (
          <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-3.5">
            <p className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-bold text-slate-900">{bill.title || t("বিল", "Bill")}</span>
              <span className="font-num text-lg font-extrabold text-emerald-700">{money(bill.total)}</span>
            </p>
            <ul className="mt-1.5 divide-y divide-slate-100">
              {keys.map((k) => (
                <li key={k} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <span className="truncate font-semibold text-slate-800">
                    {label(k)}
                    {(weights[k] ?? 1) !== 1 && <span className="font-normal text-slate-500"> · {bn(weights[k], lang)}×</span>}
                  </span>
                  <span className={`font-num font-bold ${k === ME ? "text-slate-900" : "text-amber-700"}`}>{money(shareOf(k))}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 border-t border-slate-100 pt-2 text-xs font-semibold text-slate-600">
              {payerName === ME
                ? t(`আপনি দিয়েছেন: অন্যদের কাছে পাবেন ${money(othersOwe)}`, `You paid: the others owe you ${money(othersOwe)}`)
                : payerName
                  ? meIn
                    ? t(`${payerName} দিয়েছেন: আপনি তাকে দেবেন ${money(shareOf(ME))}`, `${payerName} paid: you owe them ${money(shareOf(ME))}`)
                    : t(`${payerName} দিয়েছেন`, `${payerName} paid`)
                  : t("কয়েকজন মিলে দিয়েছেন", "Several paid")}
            </p>
            <button
              type="button"
              onClick={() => onDone({ total: bill.total, title: bill.title, names, meIn, payer, weights: ratio ? weights : {} })}
              className="mt-3 min-h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white"
            >
              {t("এই হিসাবে ফর্ম ভরুন", "Fill the form with this")}
            </button>
          </div>
        )}
        <div ref={end} />
      </div>

      <div data-sheet-footer className="sticky bottom-0 border-t border-slate-100 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
        {quick.length > 0 && (
          <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
            {quick.map((q) => (
              <button key={q} type="button" onClick={() => say(q)} className="min-h-9 shrink-0 rounded-full bg-emerald-50 px-3 text-xs font-bold text-emerald-700">
                {q}
              </button>
            ))}
          </div>
        )}
        {speech.listening && (
          <p aria-live="polite" className="mb-2 truncate text-xs font-semibold text-emerald-700">
            {speech.interim || t("বলুন, শুনছি…", "Speak, I'm listening…")}
          </p>
        )}
        {speech.error && <p className="mb-2 text-xs font-semibold text-rose-600">{speech.error}</p>}
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            say(draft);
          }}
          className="flex items-center gap-2"
        >
          {stage > 0 && (
            <button type="button" onClick={restart} aria-label={t("আবার শুরু", "Start again")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <LineInput
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            enterKeyHint="send"
            aria-label={t("উত্তর লিখুন", "Type your answer")}
            placeholder={t("লিখুন বা মাইকে বলুন", "Type, or use the mic")}
            className="min-h-11 min-w-0 flex-1 rounded-full bg-slate-100 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
          {draft.trim() || !speech.supported ? (
            <button type="submit" aria-label={t("পাঠান", "Send")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
              <Send className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={speech.listening ? speech.stop : speech.start}
              aria-label={speech.listening ? t("শোনা থামান", "Stop listening") : t("মাইকে বলুন", "Speak")}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-white ${speech.listening ? "animate-pulse bg-rose-500" : "bg-emerald-600"}`}
            >
              {speech.listening ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
            </button>
          )}
        </form>
      </div>
    </Sheet>
  );
}
