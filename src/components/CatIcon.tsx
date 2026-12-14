"use client";

import {
  Baby,
  Briefcase,
  Car,
  Clapperboard,
  Coffee,
  Coins,
  CreditCard,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HandHeart,
  HeartPulse,
  KeyRound,
  Landmark,
  Home,
  Laptop,
  Layers,
  BookOpen,
  Leaf,
  Moon,
  Music,
  PartyPopper,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Store,
  TrendingUp,
  Tv,
  Users,
  Utensils,
  Wifi,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { useCatalog } from "./CatalogProvider";

export const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  basket: ShoppingBasket,
  car: Car,
  receipt: Receipt,
  home: Home,
  heart: HeartPulse,
  school: GraduationCap,
  bag: ShoppingBag,
  film: Clapperboard,
  layers: Layers,
  briefcase: Briefcase,
  store: Store,
  gift: Gift,
  coins: Coins,
  users: Users,
  sparkles: Sparkles,
  "hand-heart": HandHeart,
  piggy: PiggyBank,
  shield: ShieldCheck,
  landmark: Landmark,
  card: CreditCard,
  moon: Moon,
  party: PartyPopper,
  key: KeyRound,
  book: BookOpen,
  trending: TrendingUp,
  undo: RotateCcw,
  // Offered for the user's own categories.
  paw: PawPrint,
  wifi: Wifi,
  dumbbell: Dumbbell,
  baby: Baby,
  plane: Plane,
  coffee: Coffee,
  phone: Smartphone,
  music: Music,
  game: Gamepad2,
  scissors: Scissors,
  wrench: Wrench,
  shirt: Shirt,
  fuel: Fuel,
  tv: Tv,
  leaf: Leaf,
  laptop: Laptop,
  pill: Pill,
};

/** A bare icon by name, as the category form offers them. */
export function IconByName({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICONS[icon] ?? Layers;
  return <Icon className={className} aria-hidden="true" />;
}

/** Just the category's icon in its colour, without the tile. */
export function CatGlyph({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const s = useCatalog().styleFor(name);
  const Icon = ICONS[s.icon] ?? Layers;
  if (s.color) return <Icon className={className} style={{ color: s.color }} aria-hidden="true" />;
  const color = s.tile.split(" ").find((c) => c.startsWith("text-")) ?? "text-slate-600";
  return <Icon className={`${className} ${color}`} aria-hidden="true" />;
}

const BOX = {
  round: "h-13 w-13 rounded-full",
  xl: "h-12 w-12 rounded-2xl",
  lg: "h-10 w-10 rounded-2xl",
  md: "h-8 w-8 rounded-xl",
  sm: "h-7 w-7 rounded-lg",
};
const GLYPH = { round: "h-6 w-6", xl: "h-5 w-5", lg: "h-4 w-4", md: "h-4 w-4", sm: "h-3.5 w-3.5" };

/**
 * A user's own colour: the tile's light tint, and the icon's colour, which .cat-tint (globals.css)
 * mixes into a dark tile in dark mode, as the built-in categories' Tailwind tiles turn dark there.
 */
const tinted = (tint: string, color?: string): CSSProperties =>
  ({ "--tint": tint, "--tint-ink": color ?? "currentColor", color } as CSSProperties);

/** An icon in its coloured tile, from a look rather than a category (the form's preview). */
export function LookIcon({
  icon,
  color,
  tint,
  size = "md",
}: {
  icon: string;
  color: string;
  tint: string;
  size?: keyof typeof BOX;
}) {
  return (
    <span className={`${BOX[size]} cat-tint flex shrink-0 items-center justify-center`} style={tinted(tint, color)} aria-hidden="true">
      <IconByName icon={icon} className={GLYPH[size]} />
    </span>
  );
}

/** A category's icon in its coloured tile, as on the transaction cards. */
export default function CatIcon({ name, size = "md" }: { name: string; size?: keyof typeof BOX }) {
  const s = useCatalog().styleFor(name);
  const Icon = ICONS[s.icon] ?? Layers;
  const style = s.tint ? tinted(s.tint, s.color) : undefined;
  return (
    <span className={`${BOX[size]} ${s.tint ? "cat-tint" : s.tile} flex shrink-0 items-center justify-center`} style={style} aria-hidden="true">
      <Icon className={GLYPH[size]} />
    </span>
  );
}
