import {
  Briefcase,
  Car,
  Clapperboard,
  Coins,
  Gift,
  GraduationCap,
  HandHeart,
  HeartPulse,
  Home,
  Layers,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Store,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { styleFor } from "@/lib/categories";

const ICONS: Record<string, LucideIcon> = {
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
};

/** Just the category's icon in its colour, without the tile. */
export function CatGlyph({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const s = styleFor(name);
  const Icon = ICONS[s.icon] ?? Layers;
  const color = s.tile.split(" ").find((c) => c.startsWith("text-")) ?? "text-slate-600";
  return <Icon className={`${className} ${color}`} aria-hidden="true" />;
}

/** A category's icon in its coloured tile, as on the transaction cards. */
export default function CatIcon({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg" | "xl" | "round";
}) {
  const s = styleFor(name);
  const Icon = ICONS[s.icon] ?? Layers;
  const box = size === "round" ? "h-13 w-13 rounded-full" : size === "xl" ? "h-12 w-12 rounded-2xl" : size === "lg" ? "h-10 w-10 rounded-2xl" : size === "md" ? "h-8 w-8 rounded-xl" : "h-7 w-7 rounded-lg";
  const icon = size === "sm" ? "h-3.5 w-3.5" : size === "round" ? "h-6 w-6" : size === "xl" ? "h-5 w-5" : "h-4 w-4";
  return (
    <span className={`${box} ${s.tile} flex shrink-0 items-center justify-center`} aria-hidden="true">
      <Icon className={icon} />
    </span>
  );
}
