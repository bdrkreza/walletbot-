"use client";

import LineInput from "@/components/LineInput";
import { onlineOnly } from "@/lib/offline-run";
import { Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { createCategory, updateCategory } from "@/app/[lang]/(app)/categories/actions";
import {
  CUSTOM_COLORS,
  CUSTOM_ICONS,
  NAME_MAX,
  SUBS_MAX,
  nameIn,
  suggestLook,
  type CustomCategory,
  type Kind,
} from "@/lib/categories";
import { useAddToCatalog, useCatalog } from "./CatalogProvider";
import { useLang, useT } from "./LangProvider";
import { IconByName, LookIcon } from "./CatIcon";
import { Sheet } from "./Sheet";
import { focusOnOpen } from "@/lib/focus";

const ICON_LABELS: Record<(typeof CUSTOM_ICONS)[number], [bn: string, en: string]> = {
  paw: ["পোষা প্রাণী", "Pets"],
  wifi: ["ইন্টারনেট", "Internet"],
  dumbbell: ["ব্যায়াম", "Exercise"],
  baby: ["শিশু", "Children"],
  plane: ["ভ্রমণ", "Travel"],
  gift: ["উপহার", "Gifts"],
  coffee: ["চা-কফি", "Tea & coffee"],
  phone: ["মোবাইল", "Mobile"],
  music: ["গান", "Music"],
  game: ["গেম", "Games"],
  scissors: ["সেলুন", "Salon"],
  wrench: ["মেরামত", "Repairs"],
  shirt: ["পোশাক", "Clothes"],
  fuel: ["জ্বালানি", "Fuel"],
  tv: ["টিভি", "TV"],
  leaf: ["গাছপালা", "Plants"],
  laptop: ["ল্যাপটপ", "Laptop"],
  pill: ["ওষুধ", "Medicine"],
  school: ["পড়াশোনা", "Education"],
  home: ["ঘর", "Home"],
  car: ["গাড়ি", "Car"],
  utensils: ["খাবার", "Food"],
  briefcase: ["কাজ", "Work"],
  coins: ["টাকা", "Money"],
};

const tintOf = (color: string) => CUSTOM_COLORS.find((c) => c.color === color)?.tint ?? "#f1f5f9";

/**
 * Makes a category of the user's own, or changes one: name, group, icon, colour and types,
 * with a preview of how it will look.
 */
export default function CategoryForm({
  kind,
  initial,
  name: startName = "",
  group: startGroup,
  onClose,
  onSaved,
}: {
  kind: Kind;
  /** The category to change; none to make a new one. */
  initial?: CustomCategory;
  /** A name to start with, e.g. what the user searched for. */
  name?: string;
  /** The group to put a new category in. */
  group?: string;
  onClose: () => void;
  onSaved: (category: CustomCategory, message: string) => void;
}) {
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const addToCatalog = useAddToCatalog();
  const groups = catalog.groupsFor(kind);
  const first = initial ?? { ...suggestLook(startName, kind), ...(startGroup ? { group: startGroup } : {}) };

  const [name, setName] = useState(initial?.name ?? startName);
  const [group, setGroup] = useState(first.group);
  const [icon, setIcon] = useState(first.icon);
  const [color, setColor] = useState(first.color);
  const [subs, setSubs] = useState<string[]>(initial?.subs.map((s) => s.name) ?? []);
  const [newSub, setNewSub] = useState("");
  // Until the user picks a look by hand, a new category's look follows its name.
  const [picked, setPicked] = useState(!!initial);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function rename(value: string) {
    setName(value);
    if (picked) return;
    const look = suggestLook(value, kind);
    setIcon(look.icon);
    setColor(look.color);
    if (!startGroup) setGroup(look.group);
  }

  function addSub() {
    const s = newSub.trim();
    if (!s) return;
    if (!subs.includes(s)) setSubs([...subs, s]);
    setNewSub("");
  }

  function save() {
    setError("");
    const input = { name, kind, icon, color, group, subs: newSub.trim() ? [...subs, newSub.trim()] : subs };
    startTransition(async () => {
      const res = await onlineOnly(t, () => (initial ? updateCategory(initial.id, input) : createCategory(input)));
      if (!res.ok) {
        setError(res.message);
        return;
      }
      addToCatalog(res.category);
      onSaved(res.category, res.message);
    });
  }

  const groupName = nameIn(groups.find((g) => g.id === group)?.name ?? "", lang);
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
      on ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-600 hover:border-emerald-400"
    }`;

  return (
    <Sheet title={initial ? t("খাত বদলান", "Edit category") : t("নতুন খাত", "New category")} onClose={onClose}>
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-4 px-5 pb-5 pt-4"
      >
        <div className="flex items-center gap-3.5 rounded-2xl bg-slate-50 p-3">
          <LookIcon icon={icon} color={color} tint={tintOf(color)} size="round" />
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900">{name.trim() || t("নতুন খাত", "New category")}</p>
            <p className="text-xs text-slate-500">
              {kind === "expense" ? t("ব্যয়", "Expense") : t("আয়", "Income")} · {t(`${groupName} গ্রুপে`, `in ${groupName}`)}
            </p>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-slate-700">{t("খাতের নাম", "Category name")}</span>
          <LineInput
            {...focusOnOpen(!initial)}
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => rename(e.target.value)}
            placeholder={t("যেমন: পোষা প্রাণী, ইন্টারনেট", "e.g. Pets, Internet")}
            className="w-full rounded-2xl border-2 border-slate-200 px-3.5 py-2.5 text-[15px] font-semibold outline-none transition focus:border-emerald-500"
          />
        </label>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-bold text-slate-700">{t("কোন গ্রুপে", "Group")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)} className={chip(group === g.id)}>
                {nameIn(g.name, lang)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-xs font-bold text-slate-700">{t("আইকন", "Icon")}</legend>
          <div className="grid grid-cols-8 gap-1.5">
            {CUSTOM_ICONS.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={t(...ICON_LABELS[k])}
                aria-pressed={icon === k}
                onClick={() => {
                  setIcon(k);
                  setPicked(true);
                }}
                className={`flex aspect-square items-center justify-center rounded-xl transition ${
                  icon === k ? "" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
                style={icon === k ? { background: tintOf(color), color, boxShadow: `0 0 0 2px ${color}` } : undefined}
              >
                <IconByName icon={k} className="h-5 w-5" />
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-xs font-bold text-slate-700">{t("রং", "Colour")}</legend>
          <div className="flex justify-between">
            {CUSTOM_COLORS.map((c, i) => (
              <button
                key={c.color}
                type="button"
                aria-label={t(`রং ${i + 1}`, `Colour ${i + 1}`)}
                aria-pressed={color === c.color}
                onClick={() => {
                  setColor(c.color);
                  setPicked(true);
                }}
                className="h-7 w-7 rounded-full transition"
                style={{ background: c.color, boxShadow: color === c.color ? `0 0 0 2px #fff, 0 0 0 4px ${c.color}` : undefined }}
              />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-xs font-bold text-slate-700">
            {t("ধরন", "Types")}{" "}
            <span className="font-normal text-slate-400">{t("(ইচ্ছা হলে, যেমন: খাবার, ডাক্তার)", "(optional, e.g. food, vet)")}</span>
          </legend>
          {subs.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {subs.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs font-semibold text-slate-700">
                  {s}
                  <button
                    type="button"
                    aria-label={t(`${s} বাদ দিন`, `Remove ${s}`)}
                    onClick={() => setSubs(subs.filter((x) => x !== s))}
                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {subs.length < SUBS_MAX && (
            <div className="flex gap-2">
              <LineInput
                value={newSub}
                maxLength={24}
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSub();
                  }
                }}
                aria-label={t("নতুন ধরনের নাম", "New type name")}
                placeholder={t("ধরনের নাম", "Type name")}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={addSub}
                aria-label={t("ধরন যোগ করুন", "Add type")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-emerald-700 hover:bg-emerald-50"
              >
                <Plus className="h-4.5 w-4.5" strokeWidth={2.4} />
              </button>
            </div>
          )}
        </fieldset>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-2xl bg-emerald-600 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? t("সেভ হচ্ছে…", "Saving…") : initial ? t("সেভ করুন", "Save") : t("খাত তৈরি করুন", "Create category")}
        </button>
      </form>
    </Sheet>
  );
}
