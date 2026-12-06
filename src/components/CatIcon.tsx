import {
  Briefcase,
  Car,
  Clapperboard,
  Coins,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Layers,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Store,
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
};

/** A category's icon in its coloured tile, as on the transaction cards. */
export default function CatIcon({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const s = styleFor(name);
  const Icon = ICONS[s.icon] ?? Layers;
  const box = size === "lg" ? "h-10 w-10 rounded-2xl" : size === "md" ? "h-8 w-8 rounded-xl" : "h-7 w-7 rounded-lg";
  const icon = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span className={`${box} ${s.tile} flex shrink-0 items-center justify-center`} aria-hidden="true">
      <Icon className={icon} />
    </span>
  );
}
