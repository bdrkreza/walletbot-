"use client";

import { Check, UserRound, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { updateName } from "@/app/[lang]/(app)/account/actions";
import { useAppUI } from "@/components/AppUI";
import LineInput from "@/components/LineInput";
import { useT } from "@/components/LangProvider";
import { haptic } from "@/lib/haptic";

const HIDDEN = "walletbot:name-card-hidden";

// Whether the card was put away on this phone, read the way React wants an outside value.
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function isHidden() {
  try {
    return localStorage.getItem(HIDDEN) === "1";
  } catch {
    return false;
  }
}

/**
 * On Home while the account has no name: sign-up no longer asks for one, so it is asked here, once,
 * and can be put away for good with the cross (the account page still sets it). Until then the
 * header shows the phone number or email. Saving needs a connection, as the account page's does.
 */
export default function NameCard() {
  const t = useT();
  const { toast } = useAppUI();
  const hidden = useSyncExternalStore(subscribe, isHidden, () => true);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  if (hidden || saved) return null;

  const hide = () => {
    try {
      localStorage.setItem(HIDDEN, "1");
    } catch {
      // Hidden for this view only.
    }
    listeners.forEach((fn) => fn());
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean || saving) return;
    setSaving(true);
    const res = await updateName(clean).catch(() => null);
    setSaving(false);
    if (!res) {
      haptic("error");
      toast(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
      return;
    }
    if (!res.ok) {
      haptic("error");
      toast(res.message);
      return;
    }
    haptic("success");
    setSaved(true);
    toast(res.message);
  }

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700" aria-hidden="true">
          <UserRound className="h-4.5 w-4.5" />
        </span>
        <p className="min-w-0 flex-1 pt-0.5 text-xs font-bold text-emerald-900">
          {t("আপনার নাম যোগ করুন", "Add your name")}
          <span className="block text-[11px] font-normal text-emerald-800">
            {t("উপরে নম্বরের বদলে আপনার নাম দেখাবে", "It shows at the top instead of your number")}
          </span>
        </p>
        <button
          type="button"
          onClick={hide}
          aria-label={t("সরিয়ে দিন", "Dismiss")}
          className="-mt-1.5 -mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-emerald-500 hover:bg-emerald-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <form onSubmit={save} autoComplete="off" noValidate className="mt-2.5 flex gap-2">
        <LineInput
          aria-label={t("আপনার নাম", "Your name")}
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="done"
          value={name}
          maxLength={60}
          placeholder={t("যেমন: রহিম উদ্দিন", "e.g. Rahim Uddin")}
          onChange={(e) => setName(e.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={!name.trim() || saving}
          aria-label={t("নাম সেভ করুন", "Save name")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white disabled:opacity-50"
        >
          <Check className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
