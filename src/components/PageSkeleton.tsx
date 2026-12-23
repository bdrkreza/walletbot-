import type { ReactNode } from "react";
import { getT } from "@/lib/i18n-server";

/**
 * Loading placeholders, one per screen, drawn in the shape the screen takes once loaded, so
 * nothing jumps when the data arrives. Grey shapes with a light sweeping across (.skeleton in
 * globals.css); in dark mode they follow the turned-around slate scale.
 */
export type SkeletonVariant =
  | "home"
  | "account"
  | "balance"
  | "budget"
  | "calendar"
  | "categories"
  | "category"
  | "dashboard"
  | "dues"
  | "emi"
  | "events"
  | "goals"
  | "notes"
  | "recurring"
  | "bills"
  | "worth"
  | "search"
  | "split"
  | "year"
  | "zakat"
  | "prices"
  | "deposits"
  | "challenges"
  | "shopping"
  | "tax"
  | "remittance"
  | "family"
  | "review"
  | "warranty"
  | "wishlist"
  | "power"
  | "trip"
  | "shops"
  | "habits"
  | "business"
  | "form"
  | "debt-form"
  | "chat"
  | "voice";

/** Screens that fill the height themselves, with their controls pinned to the bottom. */
const FULL_HEIGHT: SkeletonVariant[] = ["chat", "voice"];

/** One grey shape. */
function Bone({ className }: { className: string }) {
  return <div className={`skeleton ${className}`} />;
}

const CARD = "card-shadow rounded-3xl border border-slate-900/6 bg-white";
/** Text widths, so a list doesn't look stamped out. */
const WIDTHS = ["w-30", "w-24", "w-35", "w-27.5", "w-22", "w-32", "w-26", "w-36"];

/** The page title: an optional back link above it, an optional line under it. */
function Title({ back = false, sub = false }: { back?: boolean; sub?: boolean }) {
  return (
    <div>
      {back && <Line className="mb-3 h-4" bone="h-3 w-14 rounded-md" />}
      <Line className="h-7" bone="h-5 w-36 rounded-lg" />
      {sub && <Line className="h-4" bone="h-3 w-52 rounded-md" />}
    </div>
  );
}

/** A bone in a box as tall as the line of text it stands for, so the screen doesn't move when it comes. */
function Line({ className, bone }: { className: string; bone: string }) {
  return (
    <div className={`flex items-center ${className}`}>
      <Bone className={bone} />
    </div>
  );
}

/** Title with something on its right (a button, a switcher, tabs). */
function TitleRow({ back = false, sub = false, right }: { back?: boolean; sub?: boolean; right: string }) {
  return (
    <div>
      {back && <Line className="mb-3 h-4" bone="h-3 w-14 rounded-md" />}
      <div className="flex items-center justify-between gap-3">
        <div>
          <Line className="h-7" bone="h-5 w-32 rounded-lg" />
          {sub && <Line className="h-4" bone="h-3 w-44 rounded-md" />}
        </div>
        <Bone className={`shrink-0 ${right}`} />
      </div>
    </div>
  );
}

/** A row of an icon, two lines of text and a value on the right. */
function Row({ i, icon = "h-10 w-10 rounded-2xl", value = true, lines = 2, className = "px-3.5 py-3" }: { i: number; icon?: string; value?: boolean; lines?: 2 | 3; className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {icon && <Bone className={`shrink-0 ${icon}`} />}
      <div className="flex flex-1 flex-col gap-1.75">
        <Bone className={`h-3 rounded-md ${WIDTHS[i % WIDTHS.length]}`} />
        <Bone className="h-2.5 w-17.5 rounded-md" />
        {lines === 3 && <Bone className="h-2 w-24 rounded-md" />}
      </div>
      {value && <Bone className="h-3.5 w-16 shrink-0 rounded-md" />}
    </div>
  );
}

/** A white card holding `n` rows with lines between them. */
function ListCard({ n, ...row }: { n: number } & Omit<Parameters<typeof Row>[0], "i">) {
  return (
    <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
      {Array.from({ length: n }, (_, i) => (
        <Row key={i} i={i} {...row} />
      ))}
    </div>
  );
}

/** A grid of round icons with a label under each, as the home and category screens show. */
function IconGrid({ n, cols = 4, icon = "h-13 w-13 rounded-full", value = false }: { n: number; cols?: 3 | 4; icon?: string; value?: boolean }) {
  return (
    <div className={`grid gap-y-3 ${cols === 3 ? "grid-cols-3" : "grid-cols-4"}`}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col items-center gap-1.5 py-1">
          <Bone className={`m-0.5 ${icon}`} />
          <Bone className="my-0.5 h-2.5 w-11 rounded-md" />
          {value && <Bone className="-mt-0.5 h-2.5 w-10 rounded-md" />}
        </div>
      ))}
    </div>
  );
}

/** The "show more" toggle under a grid. */
const Fold = () => (
  <div className="mt-1 flex justify-center py-2">
    <Bone className="h-3 w-16 rounded-md" />
  </div>
);

/** A card's small heading. */
const Heading = () => <Bone className="h-3 w-24 rounded-md" />;

/** Two tiles side by side (totals), or three (stats). */
function Tiles({ n, className }: { n: 2 | 3; className: string }) {
  return (
    <div className={`grid gap-2.5 ${n === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {Array.from({ length: n }, (_, i) => (
        <Bone key={i} className={className} />
      ))}
    </div>
  );
}

/** A tab or filter bar of `n` parts. */
function Segment({ n, className = "h-9" }: { n: number; className?: string }) {
  return (
    <div className={`flex gap-1 rounded-xl bg-slate-200/60 p-1 ${className}`}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`flex-1 rounded-lg ${i === 0 ? "bg-white" : ""}`} />
      ))}
    </div>
  );
}

/** A card with an icon, title, progress bar and a row of buttons (goals, installments, events). */
function ProgressCard({ i, tall = false }: { i: number; tall?: boolean }) {
  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <Row i={i} icon="h-11 w-11 rounded-2xl" className="" />
      <Bone className="h-2.5 rounded-full" />
      <Bone className="h-2.5 w-40 rounded-md" />
      {tall && <Bone className="h-2.5 w-32 rounded-md" />}
      <div className="flex gap-2">
        <Bone className="h-9 flex-1 rounded-xl" />
        <Bone className="h-9 w-9 rounded-xl" />
        <Bone className="h-9 w-9 rounded-xl" />
      </div>
    </div>
  );
}

/** A labelled field of a form. */
function Field({ tall = false }: { tall?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Bone className="my-1 h-3 w-20 rounded-md" />
      <Bone className={`${tall ? "h-14" : "h-12"} rounded-2xl`} />
    </div>
  );
}

const SCREENS: Record<SkeletonVariant, () => ReactNode> = {
  home: () => (
    <div className="space-y-4 px-4 pt-3.5">
      <Bone className="h-44 rounded-3xl" />
      <div className={`${CARD} px-2 pb-1 pt-4`}>
        <IconGrid n={4} />
        <Fold />
      </div>
      <div className={`${CARD} space-y-3 px-2 pb-3 pt-3.5`}>
        <div className="px-2">
          <Heading />
        </div>
        <IconGrid n={4} value />
      </div>
      <Bone className="h-16 rounded-2xl" />
      <div className={`${CARD} space-y-3 px-2 pb-1 pt-3.5`}>
        <div className="px-2">
          <Heading />
        </div>
        <IconGrid n={8} value />
        <Fold />
      </div>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <Bone className="h-4 w-36 rounded-md" />
          <Bone className="h-7 w-32 rounded-xl" />
        </div>
        <Bone className="h-8.5 rounded-xl" />
        <ListCard n={3} />
      </div>
    </div>
  ),

  account: () => (
    <div className="space-y-4 px-4 pt-4">
      <Title />
      <Bone className="h-24 rounded-3xl" />
      <div className="space-y-2">
        <Bone className="mx-1 h-2.5 w-24 rounded-md" />
        <ListCard n={8} icon="h-9 w-9 rounded-xl" value={false} className="px-4 py-3" />
      </div>
    </div>
  ),

  balance: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <Title back />
      <div className="flex gap-2">
        {["w-16", "w-18", "w-14"].map((w) => (
          <Bone key={w} className={`h-7 rounded-full ${w}`} />
        ))}
      </div>
      <div className={`${CARD} space-y-3 p-4`}>
        <Bone className="h-3 w-20 rounded-md" />
        <Bone className="h-7 w-40 rounded-lg" />
        <Bone className="h-3 w-28 rounded-md" />
        <Bone className="h-47.5 rounded-2xl" />
        <Tiles n={2} className="h-18 rounded-2xl" />
      </div>
    </div>
  ),

  budget: () => (
    <div className="space-y-4 px-4 pt-4">
      <TitleRow sub right="h-8 w-28 rounded-xl" />
      <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white">
        <Row i={0} icon="h-9 w-9 rounded-xl" value={false} className="px-4 py-3" />
      </div>
      <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white p-4">
        <div className="flex items-center gap-4">
          <Bone className="h-32 w-32 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-3">
            <Bone className="h-3 w-16 rounded-md" />
            <Bone className="h-5 w-24 rounded-md" />
            <Bone className="h-3 w-16 rounded-md" />
            <Bone className="h-5 w-20 rounded-md" />
          </div>
        </div>
        <div className="mt-3 flex justify-between border-t border-slate-100 pt-2.5">
          <Bone className="h-3 w-40 rounded-md" />
          <Bone className="h-3 w-20 rounded-md" />
        </div>
      </div>
      <div className="card-shadow rounded-2xl border border-slate-900/6 bg-white px-2 pb-4 pt-3.5">
        <div className="px-2 pb-3">
          <Heading />
        </div>
        <div className="grid grid-cols-3 gap-y-4">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-1 py-1.5">
              <Bone className="h-20 w-20 rounded-full" />
              <Bone className="mt-0.5 h-3 w-14 rounded-md" />
              <Bone className="h-2.5 w-16 rounded-md" />
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-center gap-3.5">
          {[0, 1, 2].map((i) => (
            <Bone key={i} className="h-3 w-16 rounded-md" />
          ))}
        </div>
      </div>
      <div className="card-shadow flex items-center gap-3 rounded-2xl border border-slate-900/6 bg-white p-3.5">
        <Bone className="h-10 w-10 shrink-0 rounded-2xl" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Bone className="h-3 w-24 rounded-md" />
          <Bone className="h-2.5 w-44 rounded-md" />
        </div>
        <Bone className="h-8 w-20 shrink-0 rounded-xl" />
      </div>
    </div>
  ),

  calendar: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <TitleRow back right="h-7 w-32 rounded-lg" />
      <div className={`${CARD} space-y-3 p-3.5`}>
        <Bone className="h-6 w-32 rounded-lg" />
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={`w${i}`} className="flex justify-center pb-1">
              <Bone className="h-2.5 w-5 rounded-sm" />
            </div>
          ))}
          {Array.from({ length: 35 }, (_, i) => (
            <Bone key={i} className="aspect-square rounded-lg" />
          ))}
        </div>
        <Bone className="ml-auto h-3 w-56 rounded-md" />
      </div>
    </div>
  ),

  categories: () => (
    <div className="space-y-3.5 px-4 pt-3.5">
      <TitleRow sub right="h-8.5 w-36 rounded-xl" />
      <Bone className="h-11.5 rounded-2xl" />
      <div className={`${CARD} space-y-5 px-3 pb-4 pt-4`}>
        {[4, 2, 3, 4].map((n, i) => (
          <div key={i}>
            <div className="mb-2 flex items-center gap-2">
              <Bone className="h-3 w-20 rounded-md" />
              <div className="h-px flex-1 bg-slate-200/80" />
              <Bone className="h-5 w-6 rounded-full" />
            </div>
            <IconGrid n={n} value />
          </div>
        ))}
      </div>
    </div>
  ),

  // Icon, name and total in the middle; then the one card with its two views, the stats and the list.
  category: () => (
    <div className="space-y-4 px-4 pt-3.5">
      <div className="-mx-4 -mt-3.5 space-y-4 rounded-b-4xl bg-slate-100 px-4 pb-6 pt-3.5">
        <div className="flex justify-between">
          <Bone className="h-11 w-11 rounded-2xl" />
          <Bone className="mt-3.5 h-3.5 w-24 rounded-md" />
          <span className="h-11 w-11" />
        </div>
        <div className="flex flex-col items-center gap-2">
          <Bone className="h-16 w-16 rounded-[22px]" />
          <Bone className="h-4 w-28 rounded-md" />
          <Bone className="h-9 w-36 rounded-xl" />
          <Bone className="h-3 w-52 rounded-md" />
        </div>
      </div>
      <div className={`${CARD} space-y-3.5 p-4 pt-3`}>
        <Segment n={2} className="h-11 rounded-2xl" />
        <Bone className="h-3.5 rounded-full" />
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-4 rounded-md" />
        ))}
      </div>
      <Tiles n={3} className="h-15 rounded-2xl" />
      <Bone className="mx-0.5 mt-1 h-4 w-28 rounded-md" />
      <div className="space-y-1.5">
        <div className="flex justify-between px-0.5">
          <Bone className="h-3 w-16 rounded-md" />
          <Bone className="h-3 w-14 rounded-md" />
        </div>
        <ListCard n={4} icon="" className="px-3.5 py-3" />
      </div>
    </div>
  ),

  dashboard: () => (
    <div className="space-y-3 px-4 pt-4">
      <TitleRow sub right="h-10 w-22 rounded-xl" />
      <div className="flex gap-2">
        <Segment n={4} className="h-11 flex-1 rounded-2xl" />
        <Bone className="h-11 w-11 shrink-0 rounded-2xl" />
      </div>
      <div className="flex h-5 items-center justify-between">
        <Bone className="h-3.5 w-28 rounded-md" />
        <Bone className="h-3 w-12 rounded-md" />
      </div>
      <Bone className="h-12 rounded-2xl" />
      <Segment n={2} className="h-12 rounded-2xl" />
      <div className={`${CARD} space-y-3 p-4`}>
        <div className="flex justify-center">
          <div className="skeleton flex h-48 w-48 items-center justify-center rounded-full">
            <div className="h-30 w-30 rounded-full bg-white" />
          </div>
        </div>
        {[0, 1].map((i) => (
          <Bone key={i} className="h-13 rounded-xl" />
        ))}
      </div>
    </div>
  ),

  dues: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back right="h-8 w-46 rounded-xl" />
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-2 ring-1 ring-slate-200">
        <Bone className="h-12.5 rounded-xl" />
        <Bone className="h-12.5 rounded-xl" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Bone className="h-3 w-20 rounded-md" />
        <Segment n={2} className="h-9 w-38" />
      </div>
      <Segment n={3} />
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="card-shadow rounded-2xl border border-slate-900/6 bg-white">
            <Row i={i} icon="h-9 w-9 rounded-xl" className="py-2 pl-3 pr-3" />
          </div>
        ))}
      </div>
    </div>
  ),

  emi: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-28 rounded-3xl" />
      {[0, 1, 2].map((i) => (
        <ProgressCard key={i} i={i} />
      ))}
    </div>
  ),

  events: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${CARD} space-y-3 p-4`}>
          <Row i={i} icon="h-11 w-11 rounded-2xl" lines={3} className="" />
          <Bone className="h-2.5 rounded-full" />
          <div className="space-y-1.5">
            <Bone className="h-2.5 w-44 rounded-md" />
            <Bone className="h-2.5 w-52 rounded-md" />
          </div>
          <div className="space-y-2">
            {[0, 1, 2].map((j) => (
              <div key={j} className="flex justify-between">
                <Bone className={`h-2.5 rounded-md ${WIDTHS[j + 2]}`} />
                <Bone className="h-2.5 w-12 rounded-md" />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Bone className="h-8 w-32 rounded-xl" />
            <Bone className="ml-auto h-8 w-8 rounded-xl" />
            <Bone className="h-8 w-8 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  ),

  goals: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-28 rounded-3xl" />
      {[0, 1, 2].map((i) => (
        <ProgressCard key={i} i={i} />
      ))}
    </div>
  ),

  notes: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <TitleRow sub right="h-10 w-10 rounded-xl" />
      <div className="-mx-4 grid h-11 grid-cols-2 items-center border-b border-slate-200 px-4">
        <Bone className="mx-auto h-3.5 w-10 rounded-md" />
        <Bone className="mx-auto h-3.5 w-14 rounded-md" />
      </div>
      <div className="space-y-1.5">
        {Array.from({ length: 8 }, (_, i) => (
          <Bone key={i} className="h-12.5 rounded-xl" />
        ))}
      </div>
    </div>
  ),

  // Two totals in one card, then the days ahead in groups, each with its heading and sum.
  bills: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-72 rounded-3xl" />
      <Bone className="h-19 rounded-3xl" />
      {[2, 3].map((n, g) => (
        <div key={g} className="space-y-1.5">
          <div className="flex justify-between px-1">
            <Bone className="h-2.5 w-20 rounded-md" />
            <Bone className="h-2.5 w-14 rounded-md" />
          </div>
          <ListCard n={n} className="px-3.5 py-2.5" />
        </div>
      ))}
    </div>
  ),

  // The total, the four lines it is made of, then the assets written down.
  worth: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back right="h-11 w-24 rounded-xl" />
      <Bone className="h-21 rounded-2xl" />
      <ListCard n={4} icon="h-8 w-8 rounded-xl" lines={2} className="px-3.5 py-2.5" />
      <div className="space-y-2">
        <Bone className="h-3 w-24 rounded-md" />
        <ListCard n={3} className="px-3.5 py-2.5" />
      </div>
    </div>
  ),

  recurring: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Tiles n={2} className="h-19 rounded-2xl" />
      <ListCard n={6} lines={3} className="px-3.5 py-4" />
    </div>
  ),

  search: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <TitleRow back right="h-9 w-28 rounded-xl" />
      <Bone className="h-10.5 rounded-xl" />
      <Segment n={4} className="h-11 rounded-2xl" />
      <div className="flex gap-2">
        <Bone className="h-10 w-10 rounded-xl" />
        <Bone className="h-10 flex-1 rounded-xl" />
        <Bone className="h-10 w-10 rounded-xl" />
      </div>
      <div className="flex gap-1.5 overflow-hidden">
        {["w-20", "w-16", "w-14", "w-18", "w-16"].map((w, i) => (
          <Bone key={i} className={`h-7 shrink-0 rounded-full ${w}`} />
        ))}
      </div>
      <Bone className="h-10 rounded-2xl" />
      {[3, 4].map((n, g) => (
        <div key={g} className="space-y-1.5">
          <Bone className="h-2.5 w-20 rounded-md" />
          <ListCard n={n} icon="h-7 w-7 rounded-lg" className="px-3.5 py-2.5" />
        </div>
      ))}
    </div>
  ),

  split: () => (
    <div className="space-y-4 px-4 pt-3">
      <div>
        <Title back />
        <div className="mt-1 space-y-1.5">
          {["w-full", "w-full", "w-2/3"].map((w, i) => (
            <Bone key={i} className={`h-3 rounded-md ${w}`} />
          ))}
        </div>
      </div>
      <div className="flex justify-center py-1">
        <Bone className="h-12 w-44 rounded-2xl" />
      </div>
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {["w-32", "w-28", "w-24", "w-28"].map((w, i) => (
          <div key={i} className="flex items-center justify-between gap-3 px-4 py-3.5">
            <Bone className="my-0.5 h-4 w-14 rounded-md" />
            <Bone className={`my-0.5 h-4 rounded-md ${w}`} />
          </div>
        ))}
      </div>
      <div className={`${CARD} space-y-3 p-4`}>
        <div className="flex items-center justify-between">
          <Heading />
          <Bone className="h-8 w-32 rounded-xl" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-10.5 flex-1 rounded-xl" />
          <Bone className="h-10.5 w-11 rounded-xl" />
          <Bone className="h-10.5 w-10 rounded-xl" />
        </div>
        <div className="flex items-center justify-between">
          <Bone className="h-3 w-32 rounded-md" />
          <Bone className="h-8 w-24 rounded-xl" />
        </div>
        <div className="flex items-center justify-between py-2.5">
          <Bone className="h-4 w-40 rounded-md" />
          <Bone className="h-4 w-16 rounded-md" />
        </div>
      </div>
      <Bone className="h-12 rounded-2xl" />
    </div>
  ),

  year: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <TitleRow back right="h-7 w-24 rounded-lg" />
      <Tiles n={3} className="h-15 rounded-2xl" />
      <Bone className="mx-1 h-3 w-48 rounded-md" />
      <div className={`${CARD} space-y-3 p-4`}>
        <Heading />
        <div className="flex h-44 items-end gap-1.5">
          {["h-1/2", "h-2/3", "h-2/5", "h-3/4", "h-1/2", "h-4/5", "h-3/5", "h-2/3", "h-1/3", "h-3/4", "h-1/2", "h-3/5"].map((h, i) => (
            <Bone key={i} className={`flex-1 rounded-t-md ${h}`} />
          ))}
        </div>
        <Bone className="h-3 w-24 rounded-md" />
      </div>
      <Tiles n={2} className="h-18 rounded-2xl" />
      <div className={`${CARD} space-y-3 p-4`}>
        <Heading />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="flex justify-between">
              <Bone className={`h-3 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-3 w-20 rounded-md" />
            </div>
            <Bone className="h-2 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  ),

  deposits: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-24 rounded-xl" />
      <Bone className="h-32 rounded-3xl" />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Bone className="h-10 w-10 shrink-0 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-36 rounded-md" />
              <Bone className="h-2.5 w-44 rounded-md" />
            </div>
            <Bone className="h-4 w-16 rounded-md" />
          </div>
        ))}
      </div>
      <Bone className="h-20 rounded-2xl" />
    </div>
  ),

  warranty: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-24 rounded-xl" />
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-16 rounded-2xl" />
        ))}
      </div>
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 px-4 py-3">
            <div className="flex justify-between">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-3.5 w-16 rounded-md" />
            </div>
            <Bone className="h-1.5 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  ),

  wishlist: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-24 rounded-xl" />
      <Bone className="h-28 rounded-3xl" />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 px-4 py-3">
            <div className="flex justify-between">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-3.5 w-16 rounded-md" />
            </div>
            <Bone className="h-1.5 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  ),

  power: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-24 rounded-xl" />
      <Bone className="h-36 rounded-3xl" />
      <Bone className="h-24 rounded-3xl" />
      <Bone className="h-40 rounded-3xl" />
    </div>
  ),

  trip: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-24 rounded-xl" />
      <Bone className="h-60 rounded-3xl" />
      <Bone className="h-32 rounded-3xl" />
      <Bone className="h-40 rounded-3xl" />
    </div>
  ),

  shops: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-12 rounded-2xl" />
      <Bone className="h-24 rounded-3xl" />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 px-4 py-3">
            <div className="flex justify-between">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-3.5 w-16 rounded-md" />
            </div>
            <Bone className="h-1.5 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  ),

  habits: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-12 rounded-2xl" />
      <Bone className="h-36 rounded-3xl" />
      <Bone className="h-52 rounded-3xl" />
      <Bone className="h-56 rounded-3xl" />
    </div>
  ),

  business: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-20 rounded-xl" />
      <Bone className="h-11 rounded-2xl" />
      <Bone className="h-44 rounded-3xl" />
      <Bone className="h-12 rounded-2xl" />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between px-4 py-3">
            <div className="space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-20 rounded-md" />
            </div>
            <Bone className="h-4 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  ),

  review: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-104 rounded-3xl" />
      <div className="flex justify-center gap-1.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Bone key={i} className={`h-2 rounded-full ${i === 0 ? "w-5" : "w-2"}`} />
        ))}
      </div>
    </div>
  ),

  challenges: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-20 rounded-xl" />
      <Bone className="h-52 rounded-3xl" />
      {[0, 1].map((i) => (
        <div key={i} className={`${CARD} space-y-3 p-4`}>
          <div className="flex items-center gap-3">
            <Bone className="h-10 w-10 shrink-0 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-40 rounded-md" />
            </div>
            <Bone className="h-5 w-16 rounded-full" />
          </div>
          <Bone className="h-2 rounded-full" />
          <Bone className="h-3 w-48 rounded-md" />
        </div>
      ))}
    </div>
  ),

  shopping: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <div className="flex gap-2">
        <Bone className="h-12 flex-1 rounded-2xl" />
        <Bone className="h-12 w-12 rounded-2xl" />
      </div>
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Bone className="h-7 w-7 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-16 rounded-md" />
            </div>
            <Bone className="h-4 w-14 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  ),

  tax: () => (
    <div className="space-y-4 px-4 pt-3">
      <Title back sub />
      <Bone className="h-14 rounded-2xl" />
      <Bone className="h-40 rounded-3xl" />
      {[0, 1].map((n) => (
        <div key={n} className={`${CARD} space-y-3 p-4`}>
          <Heading />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex justify-between">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-3.5 w-20 rounded-md" />
            </div>
          ))}
        </div>
      ))}
    </div>
  ),

  remittance: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-28 rounded-xl" />
      <Bone className="h-40 rounded-3xl" />
      <Bone className="h-3 w-24 rounded-md" />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Bone className="h-10 w-10 shrink-0 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-40 rounded-md" />
            </div>
            <Bone className="h-4 w-16 rounded-md" />
          </div>
        ))}
      </div>
      <Bone className="h-36 rounded-3xl" />
    </div>
  ),

  family: () => (
    <div className="space-y-4 px-4 pt-3">
      <TitleRow back sub right="h-11 w-24 rounded-xl" />
      <Bone className="h-48 rounded-3xl" />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-32 rounded-md" />
            </div>
            <Bone className="h-4 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  ),

  prices: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <Title back sub />
      <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
              <Bone className="h-2.5 w-28 rounded-md" />
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <Bone className="h-3.5 w-20 rounded-md" />
              <Bone className="h-2.5 w-14 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  ),

  zakat: () => (
    <div className="space-y-3.5 px-4 pt-3">
      <Title back />
      <Bone className="h-36 rounded-3xl" />
      <div className={`${CARD} grid grid-cols-2 gap-1.5 p-1.5`}>
        <Bone className="h-10 rounded-2xl" />
        <Bone className="h-10 rounded-2xl" />
      </div>
      {[8, 1].map((n, g) => (
        <div key={g} className="space-y-2">
          <Bone className="mx-1 h-2.5 w-24 rounded-md" />
          <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="space-y-2">
                  <Bone className={`h-3.5 rounded-md ${WIDTHS[i]}`} />
                  <Bone className="h-2.5 w-24 rounded-md" />
                </div>
                <Bone className="h-8 w-32 rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      ))}
      <Bone className="h-24 rounded-2xl" />
    </div>
  ),

  // Editing an entry or a due: a heading, a two-way switch, fields, and Cancel / Save.
  form: () => (
    <div className="flex flex-col gap-5 px-5 py-5">
      <Bone className="h-7 w-40 rounded-lg" />
      <div className="grid grid-cols-2 gap-2">
        <Bone className="h-12 rounded-full" />
        <Bone className="h-12 rounded-full" />
      </div>
      <Field tall />
      <Field />
      <Field />
      <Field />
      <div className="grid grid-cols-2 gap-2">
        <Bone className="h-12 rounded-full" />
        <Bone className="h-12 rounded-full" />
      </div>
    </div>
  ),
  // The due form: no labels, the fields close together (entries/debt-edit, EditDebtForm).
  "debt-form": () => (
    <div className="flex flex-col gap-5 px-5 py-5">
      <Bone className="h-7 w-40 rounded-lg" />
      <div className="flex flex-col gap-2.5">
        <Segment n={2} className="h-13 rounded-2xl" />
        <Tiles n={2} className="h-14 rounded-2xl" />
        <Bone className="h-14 rounded-2xl" />
        <Tiles n={2} className="h-14 rounded-2xl" />
        <Segment n={5} className="h-13 rounded-2xl" />
        <div className="grid grid-cols-2 gap-2">
          <Bone className="h-12 rounded-full" />
          <Bone className="h-12 rounded-full" />
        </div>
      </div>
    </div>
  ),


  // AI chat: two round buttons around the title, a few messages, the box to type in.
  chat: () => (
    <div className="flex h-full flex-col bg-shell pt-[env(safe-area-inset-top)]">
      <div className="flex shrink-0 items-center gap-1.5 px-4 pb-3 pt-4">
        <Bone className="h-11 w-11 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col items-center gap-1.5">
          <Bone className="h-4 w-28 rounded-md" />
          <Bone className="h-3 w-40 rounded-md" />
        </div>
        <Bone className="h-11 w-11 shrink-0 rounded-full" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-4xl border-t border-line bg-ai">
        <div className="flex flex-1 flex-col gap-3.5 px-4 py-4">
          <Bone className="h-10 w-3/5 self-end rounded-[18px] rounded-br-md" />
          <div className="flex items-end gap-2.5">
            <Bone className="h-5 w-5 shrink-0 rounded-full" />
            <Bone className="h-16 w-4/5 rounded-[18px]" />
          </div>
          <Bone className="h-10 w-1/2 self-end rounded-[18px] rounded-br-md" />
          <div className="flex items-end gap-2.5">
            <Bone className="h-5 w-5 shrink-0 rounded-full" />
            <Bone className="h-10 w-2/3 rounded-[18px]" />
          </div>
        </div>
        <div className="shrink-0 px-4 pb-9 pt-1">
          <div className="card-shadow flex flex-col gap-2.5 rounded-2xl border border-line bg-card px-3 pb-3 pt-3.5">
            <Bone className="mx-1.5 my-1.5 h-4 w-40 rounded-md" />
            <div className="flex items-center gap-2">
              <Bone className="h-11 w-11 rounded-full" />
              <div className="flex-1" />
              <Bone className="h-11 w-11 rounded-full" />
              <Bone className="h-12 w-12 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  ),

  // Voice: back button and title, today's entries, then the big mic between two small buttons.
  voice: () => (
    <div className="flex h-full flex-col bg-ai pt-[env(safe-area-inset-top)]">
      <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-4">
        <Bone className="h-11 w-11 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Bone className="h-3 w-24 rounded-md" />
          <Bone className="h-5 w-36 rounded-lg" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-4">
        <div className="shrink-0 divide-y divide-slate-100 rounded-[22px] border border-line bg-white px-4">
          {[0, 1, 2].map((i) => (
            <Row key={i} i={i} icon="h-2.5 w-2.5 rounded-full" className="py-5" />
          ))}
        </div>
        <div className="flex justify-between px-1 pt-3">
          <Bone className="h-3.5 w-24 rounded-md" />
          <Bone className="h-3.5 w-16 rounded-md" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 py-3">
          <Bone className="h-16 w-56 rounded-[18px]" />
          <Bone className="h-7.5 w-12 rounded-md" />
        </div>
      </div>
      <div className="grid shrink-0 grid-cols-3 items-end px-6 pb-6 pt-2">
        {[
          ["h-14 w-14", "gap-1.5"],
          ["h-29.5 w-29.5", "gap-2"],
          ["h-14 w-14", "gap-1.5"],
        ].map(([size, gap], i) => (
          <div key={i} className={`flex flex-col items-center ${gap}`}>
            <Bone className={`rounded-full ${size}`} />
            <Bone className="h-3 w-14 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  ),
};

export default async function PageSkeleton({ variant }: { variant: SkeletonVariant }) {
  const t = await getT();
  return (
    // Shows only when the screen takes a moment (skeleton-late): one that comes quickly just
    // appears, without a flash of loading shapes first.
    <div aria-busy="true" className={`skeleton-late ${FULL_HEIGHT.includes(variant) ? "h-full" : "pb-6"}`}>
      {SCREENS[variant]()}
      <span className="sr-only">{t("লোড হচ্ছে…", "Loading…")}</span>
    </div>
  );
}
