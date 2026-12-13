"use client";

import { Check, Minus, Plus, RotateCcw } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { bn } from "@/lib/format";
import {
  NAV_MAX,
  NAV_MIN,
  NAV_STYLES,
  NAV_WIDGETS,
  bigSlot,
  getNavLayout,
  getServerNavLayout,
  isDefaultNav,
  resizeNav,
  subscribeNavLayout,
  type NavStyle,
  type NavWidget,
} from "@/lib/nav-layout";
import { changeNav } from "@/lib/nav-sync";
import { radioKeys } from "@/lib/radio-keys";
import { NavBar } from "./BottomNav";
import { useLang, useT } from "./LangProvider";
import { navWidgets } from "./nav-widgets";
import { Sheet } from "./Sheet";

/**
 * The bottom bar, made one's own: pick one of five designs, how many buttons (3 to 7), and which.
 * Every change shows at once on the real bar below the sheet.
 */
export default function NavCustomizer({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const layout = useSyncExternalStore(subscribeNavLayout, getNavLayout, getServerNavLayout);
  const all = navWidgets(t);
  // The place on the bar the next tapped button goes to; the big middle one to start with.
  const [picked, setSlot] = useState(2);
  const num = (n: number) => bn(n, lang);
  const count = layout.slots.length;
  const mid = bigSlot(count);
  // A place that went when the bar got shorter: the last one instead.
  const slot = Math.min(picked, count - 1);

  const names: Record<NavStyle, string> = {
    classic: t("ক্লাসিক", "Classic"),
    floating: t("ভাসমান পিল", "Floating pill"),
    minimal: t("মিনিমাল", "Minimal"),
    tabs: t("সমান ট্যাব", "Even tabs"),
    dock: t("ডার্ক ডক", "Dark dock"),
  };

  const place = (id: NavWidget) => {
    const slots = [...layout.slots];
    const from = slots.indexOf(id);
    if (from === slot) return;
    // Already elsewhere on the bar: the two swap places, so no button shows twice.
    if (from >= 0) slots[from] = slots[slot];
    slots[slot] = id;
    changeNav({ ...layout, slots });
    // On to the next place, so filling the bar is tap, tap, tap.
    setSlot((slot + 1) % count);
  };

  const resize = (next: number) => {
    changeNav({ ...layout, slots: resizeNav(layout.slots, next) });
    setSlot(bigSlot(next) >= 0 ? bigSlot(next) : 0);
  };

  const isDefault = isDefaultNav(layout);
  const placeName = (i: number) =>
    i === mid ? t("মাঝের বড় বোতাম", "Big middle button") : t(`${num(i + 1)} নম্বর জায়গা`, `Place ${i + 1}`);
  const stepBtn = "flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition hover:bg-slate-200 disabled:opacity-35";

  return (
    <Sheet title={t("নিচের বার সাজান", "Arrange the bottom bar")} onClose={onClose}>
      <div className="space-y-6 pb-2">
        <section>
          <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("ডিজাইন", "Design")}</h3>
          <div role="radiogroup" aria-label={t("বারের ডিজাইন", "Bar design")} onKeyDown={(e) => radioKeys(e)} className="space-y-2.5">
            {NAV_STYLES.map((style) => {
              const on = layout.style === style;
              return (
                <button
                  key={style}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => changeNav({ ...layout, style })}
                  className={`block w-full overflow-hidden rounded-2xl border-2 text-left transition ${
                    on ? "border-emerald-500" : "border-slate-900/6 hover:border-slate-300"
                  }`}
                >
                  <span className="flex items-center justify-between px-3 pt-2 text-sm font-bold text-slate-900">
                    {names[style]}
                    {on && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  {/* Room above for the middle button that rises out of the bar. */}
                  <span className="block bg-shell pt-8">
                    <NavBar layout={{ ...layout, style }} preview />
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={layout.labels}
            onClick={() => changeNav({ ...layout, labels: !layout.labels })}
            className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3 text-left transition hover:bg-slate-100"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-slate-900">{t("বোতামের নাম দেখান", "Show button names")}</span>
              <span className="block text-[11px] text-slate-500">
                {layout.labels
                  ? t("আইকনের নিচে নাম থাকে", "Names show under the icons")
                  : t("শুধু আইকন, বার আরও ছোট", "Icons only, a slimmer bar")}
              </span>
            </span>
            <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${layout.labels ? "bg-emerald-600" : "bg-slate-300"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${layout.labels ? "left-5.5" : "left-0.5"}`} />
            </span>
          </button>
        </section>

        <section>
          <h3 className="mb-1 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">{t("বারের বোতাম", "Buttons on the bar")}</h3>
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-slate-50 p-2 pl-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-slate-900">{t("কয়টা বোতাম", "How many buttons")}</span>
              <span className="block text-[11px] text-slate-500">
                {mid >= 0
                  ? t("বিজোড় সংখ্যায় মাঝে বড় বোতাম থাকে", "An odd number keeps a big middle button")
                  : t("জোড় সংখ্যায় সব বোতাম সমান", "An even number makes every button the same size")}
              </span>
            </span>
            <button type="button" onClick={() => resize(count - 1)} disabled={count <= NAV_MIN} aria-label={t("একটা বোতাম কমান", "One button fewer")} className={stepBtn}>
              <Minus className="h-4 w-4" />
            </button>
            <span aria-live="polite" className="font-num w-6 text-center text-lg font-bold text-slate-900">
              {num(count)}
            </span>
            <button type="button" onClick={() => resize(count + 1)} disabled={count >= NAV_MAX} aria-label={t("একটা বোতাম বাড়ান", "One button more")} className={stepBtn}>
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-2.5 px-1 text-xs text-slate-500">
            {t("একটা জায়গা বেছে নিন, তারপর নিচ থেকে যে বোতাম চান সেটা চাপুন।", "Pick a place, then tap the button you want there.")}
          </p>
          <div role="radiogroup" aria-label={t("বারের জায়গা", "Place on the bar")} onKeyDown={(e) => radioKeys(e)} className="mb-3 grid gap-1" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
            {layout.slots.map((id, i) => {
              const w = all[id];
              const Icon = w.icon;
              const on = slot === i;
              return (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  aria-label={`${placeName(i)}: ${w.label}`}
                  onClick={() => setSlot(i)}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border-2 px-0.5 py-2 transition ${
                    on ? "border-emerald-500 bg-emerald-50" : "border-slate-900/6 bg-white hover:border-slate-300"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${
                      i === mid ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="w-full truncate text-center text-[10px] font-bold text-slate-700">{w.label}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-2 px-1 text-xs font-bold text-emerald-700">
            {t(`${placeName(slot)}-এ কী থাকবে?`, `What goes in: ${placeName(slot).toLowerCase()}?`)}
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {NAV_WIDGETS.map((id) => {
              const w = all[id];
              const Icon = w.icon;
              const at = layout.slots.indexOf(id);
              const here = at === slot;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => place(id)}
                  aria-pressed={here}
                  aria-label={`${w.aria ?? w.label}${at >= 0 && !here ? t(" (বারে আছে, জায়গা বদলাবে)", " (on the bar, will swap)") : ""}`}
                  className={`relative flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-2.5 transition ${
                    here ? "bg-emerald-600 text-white" : at >= 0 ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="w-full truncate text-center text-[11px] font-semibold">{w.label}</span>
                  {at >= 0 && !here && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                </button>
              );
            })}
          </div>
        </section>

        {!isDefault && (
          <button
            type="button"
            onClick={() => {
              changeNav(null);
              setSlot(bigSlot(5));
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-900/8 bg-white py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" />
            {t("আগের মতো করুন", "Back to the usual bar")}
          </button>
        )}
      </div>
    </Sheet>
  );
}
