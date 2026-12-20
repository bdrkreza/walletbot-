"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, Minus, Pencil, PiggyBank, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { CUSTOM_COLORS } from "@/lib/categories";
import { bn, money, shortDate } from "@/lib/format";
import { runOrKeep } from "@/lib/offline-run";
import { focusOnOpen } from "@/lib/focus";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyGoals } from "@/lib/waiting-apply";

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline: string | null;
  color: string;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

function GoalsView({ goals, missing, today }: { goals: Goal[]; missing: boolean; today: string }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [moving, setMoving] = useState<{ goal: Goal; out: boolean } | null>(null);

  const totalSaved = goals.reduce((s, g) => s + g.saved, 0);
  const totalTarget = goals.reduce((s, g) => s + g.target, 0);

  function remove(g: Goal) {
    confirm({
      title: t("লক্ষ্য মুছবেন?", "Delete this goal?"),
      message: t(`"${g.name}" আর তার জমার হিসাব মুছে যাবে।`, `"${g.name}" and what it has saved will be deleted.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteGoal", [g.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${g.name}`, `To delete · ${g.name}`) })).message),
    });
  }

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("সঞ্চয়ের লক্ষ্য", "Savings goals")}</h2>
        <p className="text-xs text-slate-500">{t("ঈদ, ফোন, ভ্রমণ: লক্ষ্য ঠিক করে একটু একটু জমান", "Eid, a phone, a trip: set a goal and save towards it")}</p>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {goals.length > 0 && (
        <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
          <div className="hero-pattern pointer-events-none absolute inset-0" />
          <div className="relative">
            <span className="text-xs font-medium text-emerald-100">{t("মোট জমা", "Saved in all")}</span>
            <p className="font-num text-3xl font-extrabold">{money(totalSaved)}</p>
            <p className="font-num mt-1 text-xs text-emerald-100">
              {t(`লক্ষ্য ${money(totalTarget)}`, `of ${money(totalTarget)}`)} · {totalTarget ? Math.round((totalSaved / totalTarget) * 100) : 0}%
            </p>
          </div>
        </section>
      )}

      {goals.length === 0 ? (
        <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-8 text-center">
          <PiggyBank className="mx-auto mb-2 h-9 w-9 text-slate-300" />
          <p className="text-xs font-bold text-slate-700">{t("এখনো কোনো লক্ষ্য নেই", "No goals yet")}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{t("যেমন: ঈদের জন্য ৳১০,০০০", "For example: ৳10,000 for Eid")}</p>
        </div>
      ) : (
        goals.map((g) => {
          const pct = Math.min(100, (g.saved / g.target) * 100);
          const left = Math.max(0, g.target - g.saved);
          const days = g.deadline ? daysBetween(today, g.deadline) : null;
          const done = left === 0;
          // What to put aside each month to make it in time.
          const perMonth = days !== null && days > 0 && !done ? left / Math.max(1, days / 30) : null;
          return (
            <article key={g.id} className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white" style={{ background: g.color }} aria-hidden="true">
                  <PiggyBank className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold text-slate-900">{g.name}</h3>
                  <p className="font-num text-[11px] text-slate-500">
                    {money(g.saved)} / {money(g.target)}
                    {g.deadline && ` · ${shortDate(g.deadline, lang)}`}
                  </p>
                </div>
                <span className="font-num text-lg font-extrabold" style={{ color: g.color }}>
                  {Math.floor(pct)}%
                </span>
              </div>

              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.floor(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={g.name}>
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: g.color }} />
              </div>

              <p className="mt-2 text-[11px] text-slate-500">
                {done
                  ? t("লক্ষ্য পূরণ হয়েছে 🎉", "Goal reached 🎉")
                  : days !== null && days < 0
                    ? t(`তারিখ পার হয়েছে · আরও ${money(left)} বাকি`, `Past the date · ${money(left)} to go`)
                    : days === 0
                      ? t(`আজই শেষ দিন · আরও ${money(left)} বাকি`, `Today is the last day · ${money(left)} to go`)
                    : perMonth !== null
                      ? t(`আরও ${money(left)} · মাসে ${money(Math.ceil(perMonth))} করে জমালে সময়মতো হবে`, `${money(left)} to go · save ${money(Math.ceil(perMonth))} a month to make it`)
                      : t(`আরও ${money(left)} বাকি`, `${money(left)} to go`)}
                {days !== null && days > 0 && !done && t(` · ${bn(days)} দিন বাকি`, ` · ${days} days left`)}
              </p>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMoving({ goal: g, out: false })}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" /> {t("জমা করুন", "Add money")}
                </button>
                <button
                  type="button"
                  disabled={g.saved === 0}
                  onClick={() => setMoving({ goal: g, out: true })}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"
                >
                  <Minus className="h-3.5 w-3.5" /> {t("তুলুন", "Take out")}
                </button>
                <button type="button" onClick={() => setEditing(g)} aria-label={t("এডিট", "Edit")} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => remove(g)} aria-label={t("মুছুন", "Delete")} className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          );
        })
      )}

      <div className="pointer-events-none sticky bottom-4 z-10 flex justify-end">
        <button
          type="button"
          disabled={missing}
          onClick={() => setEditing("new")}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          {t("নতুন লক্ষ্য", "New goal")}
        </button>
      </div>

      {editing && (
        <GoalSheet
          goal={editing === "new" ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast(m);
          }}
        />
      )}
      {moving && (
        <MoneySheet
          goal={moving.goal}
          out={moving.out}
          onClose={() => setMoving(null)}
          onSaved={(m) => {
            setMoving(null);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

const field =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30";

function GoalSheet({ goal, today, onClose, onSaved }: { goal: Goal | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? String(goal.target) : "");
  const [deadline, setDeadline] = useState(goal?.deadline ?? "");
  const [color, setColor] = useState(goal?.color ?? CUSTOM_COLORS[0].color);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <Sheet title={goal ? t("লক্ষ্য বদলান", "Edit goal") : t("নতুন লক্ষ্য", "New goal")} onClose={onClose} tall={false}>
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const value = parseAmountInput(target);
          if (value === null || !Number.isFinite(value) || value <= 0) return setError(t("লক্ষ্যের অঙ্ক দিন।", "Enter the target amount."));
          start(async () => {
            const res = await runOrKeep("saveGoal", [{ id: goal?.id, name, target: value, deadline, color }], t, {
              label: goal ? t(`লক্ষ্য বদল · ${name}`, `Goal change · ${name}`) : t(`নতুন লক্ষ্য · ${name}`, `New goal · ${name}`),
              amount: value,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-3 p-5"
      >
        <label className="block text-xs font-bold text-slate-700">
          {t("কিসের জন্য?", "What for?")}
          <input {...focusOnOpen(!goal)} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t("যেমন: ঈদের কেনাকাটা", "e.g. Eid shopping")} className={`${field} mt-1`} />
        </label>
        <label className="block text-xs font-bold text-slate-700">
          {t("কত টাকা লাগবে?", "How much?")}
          <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="10000" className={`${field} font-num mt-1`} />
        </label>
        <label className="block text-xs font-bold text-slate-700">
          {t("কবের মধ্যে? (না দিলেও চলবে)", "By when? (optional)")}
          <input type="date" value={deadline} min={today} onChange={(e) => setDeadline(e.target.value)} className={`${field} mt-1`} />
        </label>
        <div>
          <span className="text-xs font-bold text-slate-700">{t("রং", "Colour")}</span>
          <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label={t("রং", "Colour")}>
            {CUSTOM_COLORS.map((c) => (
              <button
                key={c.color}
                type="button"
                role="radio"
                aria-checked={color === c.color}
                aria-label={c.color}
                onClick={() => setColor(c.color)}
                className={`h-8 w-8 rounded-full ring-2 ring-offset-2 transition ${color === c.color ? "ring-slate-900" : "ring-transparent"}`}
                style={{ background: c.color }}
              />
            ))}
          </div>
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60">
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

function MoneySheet({ goal, out, onClose, onSaved }: { goal: Goal; out: boolean; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const left = Math.max(0, goal.target - goal.saved);

  return (
    <Sheet title={out ? t(`${goal.name} থেকে তুলুন`, `Take out of ${goal.name}`) : t(`${goal.name}-এ জমা করুন`, `Add to ${goal.name}`)} onClose={onClose} tall={false}>
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const value = parseAmountInput(amount);
          if (value === null || !Number.isFinite(value) || value <= 0) return setError(t("টাকার পরিমাণ দিন।", "Enter an amount."));
          if (out && value > goal.saved) return setError(t(`জমা আছে ${money(goal.saved)}।`, `Only ${money(goal.saved)} is saved.`));
          start(async () => {
            const change = out ? -value : value;
            // Kept with what the goal holds as this phone shows it (what already waits for it laid
            // over it, components/use-waiting-items), so it is added once, and only to that.
            const seen = goal.saved;
            const res = await runOrKeep("addToGoal", [goal.id, change], t, {
              label: out ? t(`তোলা · ${goal.name}`, `Take out · ${goal.name}`) : t(`জমা · ${goal.name}`, `Add · ${goal.name}`),
              done: out
                ? t("তুলে নেওয়া হয়েছে", "Taken out")
                : seen + value >= goal.target
                  ? t("অভিনন্দন! লক্ষ্য পূরণ হয়েছে 🎉", "Congratulations! Goal reached 🎉")
                  : t("জমা হয়েছে", "Added"),
              amount: value,
              offlineArgs: [goal.id, change, seen],
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-3 p-5"
      >
        <div className="flex items-baseline justify-center gap-1">
          <span className="font-num text-3xl font-extrabold text-slate-300">৳</span>
          <input
            {...focusOnOpen()}
            inputMode="decimal"
            aria-label={t("টাকার পরিমাণ", "Amount")}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            size={Math.max(amount.length, 1)}
            className="font-num min-w-[1ch] bg-transparent text-center text-5xl font-extrabold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
          />
        </div>
        {!out && left > 0 && (
          <div className="flex justify-center gap-2">
            {[500, 1000, left].map((n, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setAmount(String(n))}
                className="font-num rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 hover:text-emerald-700 hover:ring-emerald-300"
              >
                {i === 2 ? t(`বাকি সব (${bn(n, lang)})`, `All the rest (${bn(n, lang)})`) : `+${bn(n, lang)}`}
              </button>
            ))}
          </div>
        )}
        <p className="text-center text-[11px] text-slate-500">
          {t("এটি শুধু লক্ষ্যের হিসাব; আপনার আয়-ব্যয়ে যোগ হবে না।", "This only tracks the goal; it doesn't change your income or expense.")}
        </p>
        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className={`w-full rounded-2xl py-3 text-sm font-bold text-white shadow-md transition disabled:opacity-60 ${out ? "bg-slate-800 hover:bg-slate-900" : "bg-emerald-600 hover:bg-emerald-700"}`}
        >
          {pending ? t("সেভ হচ্ছে…", "Saving…") : out ? t("তুলে নিন", "Take out") : t("জমা করুন", "Add money")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function GoalsClient(props: import("react").ComponentProps<typeof GoalsView>) {
  useRememberScreen("goals", props);
  return <GoalsShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function GoalsRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="goals" fallback={children} view={(props: import("react").ComponentProps<typeof GoalsView>) => <GoalsShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function GoalsShown(props: import("react").ComponentProps<typeof GoalsView>) {
  return <GoalsView {...useWaitingItems(props, applyGoals)} />;
}
