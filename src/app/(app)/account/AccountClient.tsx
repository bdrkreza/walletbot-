"use client";

import {
  ChevronRight,
  LogOut,
  MessageSquareX,
  Mic,
  Pencil,
  LayoutGrid,
  Target,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { useAppUI } from "@/components/AppUI";
import { Sheet } from "@/components/Sheet";
import { clearChatHistory } from "../chat-actions";
import { updateName } from "./actions";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

function Row({
  icon: Icon,
  tile,
  title,
  sub,
  href,
  onClick,
  danger = false,
}: {
  icon: LucideIcon;
  tile: string;
  title: string;
  sub?: string;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  const body: ReactNode = (
    <>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tile}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-bold ${danger ? "text-rose-600" : "text-slate-900"}`}>{title}</span>
        {sub && <span className="font-num block truncate text-[11px] text-slate-500">{sub}</span>}
      </span>
      {!danger && <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />}
    </>
  );
  const cls = "flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

export default function AccountClient({
  name,
  contact,
  method,
  budgetText,
  salaryText,
}: {
  name: string;
  contact: string;
  method: string;
  budgetText: string;
  salaryText: string;
}) {
  const { confirm, toast } = useAppUI();
  const [editingName, setEditingName] = useState(false);
  const initials = name ? [...name].slice(0, 2).join("") : null;

  function askClearChat() {
    confirm({
      title: "AI চ্যাট মুছে ফেলবেন?",
      message: "চ্যাটের সব মেসেজ মুছে যাবে। সেভ করা হিসাব মুছবে না।",
      confirmLabel: "হ্যাঁ, মুছুন",
      onConfirm: async () => {
        const { ok } = await clearChatHistory().catch(() => ({ ok: false }));
        toast(ok ? "AI চ্যাট মুছে ফেলা হয়েছে" : "মোছা যায়নি। আবার চেষ্টা করুন।");
      },
    });
  }

  return (
    <div className="space-y-4 px-4 pb-6 pt-4">
      <h2 className="text-lg font-bold text-slate-900">অ্যাকাউন্ট</h2>

      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
        <div className="hero-pattern pointer-events-none absolute inset-0" />
        <div className="relative flex items-center gap-3.5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-bold ring-2 ring-white/30">
            {initials ?? <UserRound className="h-7 w-7" />}
          </span>
          <div className="min-w-0 flex-1">
            {name ? (
              <p className="truncate text-lg font-bold">{name}</p>
            ) : (
              <p className="text-sm font-semibold text-emerald-100">এখনো নাম দেওয়া হয়নি</p>
            )}
            {contact && <p className="font-num truncate text-xs text-emerald-100">{contact}</p>}
            <span className="mt-1 inline-block rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">{method}</span>
          </div>
          <button
            type="button"
            onClick={() => setEditingName(true)}
            aria-label={name ? "নাম বদলান" : "নাম যোগ করুন"}
            className={`shrink-0 rounded-xl text-xs font-bold transition ${
              name ? "bg-white/15 p-2 hover:bg-white/25" : "bg-white px-3 py-2 text-emerald-800 hover:bg-emerald-50"
            }`}
          >
            {name ? <Pencil className="h-4 w-4" /> : "নাম দিন"}
          </button>
        </div>
      </section>

      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">হিসাবের সেটিং</h3>
        <div className={`${CARD} divide-y divide-slate-100`}>
          <Row icon={Target} tile="bg-emerald-50 text-emerald-700" title="মাসের মোট বাজেট" sub={budgetText} href="/budget" />
          <Row icon={Wallet} tile="bg-teal-50 text-teal-600" title="মাসিক বেতন (নিজে থেকে যোগ)" sub={salaryText} href="/budget" />
          <Row icon={LayoutGrid} tile="bg-violet-50 text-violet-600" title="খাতসমূহ" sub="খাতভিত্তিক আয়-ব্যয়" href="/categories" />
          <Row icon={Users} tile="bg-amber-50 text-amber-700" title="বাকি ও পাওনা" sub="ধার দেওয়া-নেওয়ার তালিকা" href="/dues" />
        </div>
      </div>

      <div>
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">AI সহকারী</h3>
        <div className={`${CARD} divide-y divide-slate-100`}>
          <Row icon={Mic} tile="bg-slate-900 text-white" title="বলে হিসাব রাখুন" sub="মাইক চেপে খরচ বলুন" href="/voice" />
          <Row icon={MessageSquareX} tile="bg-slate-100 text-slate-600" title="AI চ্যাট মুছে ফেলুন" sub="সেভ করা হিসাব থাকবে" onClick={askClearChat} />
        </div>
      </div>

      <form action="/auth/signout" method="post" className={CARD}>
        <button className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-rose-50">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <LogOut className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-rose-600">লগআউট</span>
        </button>
      </form>

      <p className="pt-1 text-center text-[11px] text-slate-400">My Wallet · কথা বলেই হিসাব রাখুন</p>

      {editingName && (
        <NameSheet
          name={name}
          onClose={() => setEditingName(false)}
          onSaved={(m) => {
            setEditingName(false);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

function NameSheet({ name, onClose, onSaved }: { name: string; onClose: () => void; onSaved: (m: string) => void }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <Sheet title={name ? "নাম বদলান" : "আপনার নাম দিন"} onClose={onClose} tall={false}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await updateName(value);
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-3 p-5"
      >
        <label htmlFor="fullName" className="block text-xs font-bold text-slate-700">
          নাম (হেডারে ও চ্যাটে দেখাবে)
        </label>
        <input
          id="fullName"
          autoFocus
          autoComplete="name"
          value={value}
          maxLength={60}
          onChange={(e) => setValue(e.target.value)}
          placeholder="যেমন: রেজাউল করিম"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
        />
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !value.trim()}
          className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? "সেভ হচ্ছে…" : "সেভ করুন"}
        </button>
      </form>
    </Sheet>
  );
}
