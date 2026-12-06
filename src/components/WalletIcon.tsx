import { Banknote, Landmark, Smartphone, Zap, type LucideIcon } from "lucide-react";
import { walletMeta, type WalletId } from "@/lib/wallets";

const ICONS: Record<WalletId, LucideIcon> = {
  cash: Banknote,
  bkash: Smartphone,
  nagad: Zap,
  bank: Landmark,
};

export default function WalletIcon({ id, size = "md" }: { id: WalletId; size?: "sm" | "md" }) {
  const w = walletMeta(id);
  const Icon = ICONS[w.id];
  return (
    <span
      className={`${size === "md" ? "h-7 w-7 rounded-xl" : "h-6 w-6 rounded-lg"} flex shrink-0 items-center justify-center bg-linear-to-br ${w.gradient} text-white`}
      aria-hidden="true"
    >
      <Icon className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} />
    </span>
  );
}
