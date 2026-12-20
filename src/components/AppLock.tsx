"use client";

import { Delete, Fingerprint, Lock } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { forgetSessionUser } from "@/lib/offline-queue";
import {
  checkPin,
  lockState,
  markLocked,
  markUnlocked,
  pinLength,
  pinTriesLeft,
  pinWait,
  removeLock,
  RELOCK_MS,
  subscribeLock,
  subscribePinWait,
  unlockWithBio,
  wrongPin,
} from "@/lib/app-lock";
import { bn } from "@/lib/format";
import { haptic } from "@/lib/haptic";
import { useLang, useT } from "./LangProvider";
import { DeviceField } from "./DeviceCheck";

/** Whether the <html> element carries the "locked" class (set before paint by the lock script). */
function subscribeLockedClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const lockedNow = () => document.documentElement.classList.contains("locked");

/**
 * The PIN screen over the app while it is locked, and the relock after the app has been in the
 * background for a minute. Renders nothing when no lock is set up. `fullPage` covers the whole
 * window, for pages outside the app's frame such as the printable report.
 */
export default function AppLock({ fullPage = false }: { fullPage?: boolean }) {
  const t = useT();
  const state = useSyncExternalStore(subscribeLock, lockState, () => "none" as const);
  const locked = useSyncExternalStore(subscribeLockedClass, lockedNow, () => false);
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const lang = useLang();
  // Seconds left of the wait that too many wrong PINs have earned; the pad is shut meanwhile.
  const wait = useSyncExternalStore(subscribePinWait, pinWait, () => 0);
  const [triesLeft, setTriesLeft] = useState<number | null>(null);
  const checking = useRef(0);
  const panel = useRef<HTMLDivElement>(null);

  // The PIN pad takes focus, so the keyboard and screen readers start here, not behind it.
  useEffect(() => {
    if (state !== "none" && locked) panel.current?.focus();
  }, [state, locked]);

  // Hidden for a while: ask again when it comes back.
  useEffect(() => {
    if (state === "none") return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > RELOCK_MS) markLocked();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [state]);

  if (state === "none" || !locked) return null;

  async function type(digit: string) {
    if (wait > 0 || pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    setWrong(false);
    if (next.length < 4) return;
    const run = ++checking.current;
    const ok = await checkPin(next);
    if (run !== checking.current) return; // A later digit is being checked.
    if (ok) {
      setPin("");
      markUnlocked();
    } else if (next.length >= (pinLength() ?? 6)) {
      // A whole PIN was typed and it was wrong: that is one try.
      wrongPin();
      haptic("error");
      setTriesLeft(pinTriesLeft());
      setWrong(true);
      setPin("");
    }
  }

  async function bio() {
    if (await unlockWithBio()) {
      setPin("");
      markUnlocked();
    }
  }

  const key = "flex h-16 items-center justify-center rounded-2xl text-2xl font-bold text-slate-900 transition active:scale-95 active:bg-slate-200 hover:bg-slate-100";

  return (
    <div
      ref={panel}
      tabIndex={-1}
      data-app-lock
      role="dialog"
      aria-modal="true"
      aria-label={t("অ্যাপ লক", "App lock")}
      className={`${fullPage ? "fixed" : "absolute"} inset-0 z-80 flex flex-col items-center justify-center bg-shell px-8 outline-none`}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg">
        <Lock className="h-7 w-7" />
      </span>
      <h2 className="mt-4 text-lg font-bold text-slate-900">{t("PIN দিন", "Enter your PIN")}</h2>
      <p className={`mt-1 min-h-4 text-center text-xs font-semibold ${wrong || wait > 0 ? "text-rose-600" : "text-slate-500"}`} role="alert">
        {wait > 0
          ? t(
              `অনেকবার ভুল হয়েছে। ${wait >= 60 ? `${bn(Math.ceil(wait / 60), lang)} মিনিট` : `${bn(wait, lang)} সেকেন্ড`} পর আবার চেষ্টা করুন`,
              `Too many wrong tries. Try again in ${wait >= 60 ? `${Math.ceil(wait / 60)} min` : `${wait} s`}`,
            )
          : wrong
            ? triesLeft !== null && triesLeft > 0 && triesLeft <= 2
              ? t(`PIN মেলেনি। আর ${bn(triesLeft, lang)} বার ভুল হলে অপেক্ষা করতে হবে`, `Wrong PIN. ${triesLeft} more wrong ${triesLeft === 1 ? "try" : "tries"} and you will have to wait`)
              : t("PIN মেলেনি, আবার চেষ্টা করুন", "Wrong PIN, try again")
            : ""}
      </p>
      <div className="mt-4 flex gap-3" aria-label={t(`${pin.length}টি সংখ্যা দেওয়া হয়েছে`, `${pin.length} digits entered`)}>
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full transition ${i < pin.length ? "bg-emerald-600" : "bg-slate-300"} ${wrong ? "bg-rose-500" : ""}`} />
        ))}
      </div>

      <div className="mt-8 grid w-full max-w-64 grid-cols-3 gap-2" onKeyDown={(e) => /^\d$/.test(e.key) && void type(e.key)}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" disabled={wait > 0} onClick={() => void type(d)} className={`${key} font-num disabled:opacity-40`}>
            {d}
          </button>
        ))}
        {state === "bio" ? (
          <button type="button" onClick={() => void bio()} aria-label={t("আঙুলের ছাপ দিয়ে খুলুন", "Unlock with fingerprint")} className={`${key} text-emerald-700`}>
            <Fingerprint className="h-7 w-7" />
          </button>
        ) : (
          <span />
        )}
        <button type="button" disabled={wait > 0} onClick={() => void type("0")} className={`${key} font-num disabled:opacity-40`}>
          0
        </button>
        <button type="button" onClick={() => setPin((p) => p.slice(0, -1))} aria-label={t("মুছুন", "Delete")} className={`${key} text-slate-500`}>
          <Delete className="h-6 w-6" />
        </button>
      </div>

      <form autoComplete="off"
        action="/auth/signout"
        method="post"
        onSubmit={() => {
          removeLock();
          forgetSessionUser();
        }}
        className="mt-8"
      >
        <DeviceField />
        <button className="text-xs font-semibold text-slate-500 underline underline-offset-2">
          {t("PIN ভুলে গেছেন? লগআউট করে আবার লগইন করুন", "Forgot the PIN? Log out and sign in again")}
        </button>
      </form>
    </div>
  );
}
