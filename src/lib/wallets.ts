import type { Lang } from "./i18n";

export const WALLET_IDS = ["cash", "bkash", "nagad", "bank"] as const;
export type WalletId = (typeof WALLET_IDS)[number];

export interface WalletMeta {
  id: WalletId;
  label: string;
  labelEn: string;
  /** Gradient classes for the wallet's icon tile. */
  gradient: string;
  /** Small badge on transaction cards. */
  badge: string;
}

export const WALLETS: WalletMeta[] = [
  { id: "cash", label: "নগদ ক্যাশ", labelEn: "Cash", gradient: "from-emerald-500 to-emerald-700", badge: "bg-emerald-50 text-emerald-700" },
  { id: "bkash", label: "বিকাশ", labelEn: "bKash", gradient: "from-pink-500 to-rose-600", badge: "bg-pink-50 text-pink-700" },
  { id: "nagad", label: "নগদ অ্যাপ", labelEn: "Nagad", gradient: "from-orange-500 to-amber-600", badge: "bg-orange-50 text-orange-700" },
  { id: "bank", label: "ব্যাংক", labelEn: "Bank", gradient: "from-indigo-500 to-blue-700", badge: "bg-indigo-50 text-indigo-700" },
];

export const isWallet = (v: unknown): v is WalletId =>
  typeof v === "string" && (WALLET_IDS as readonly string[]).includes(v);

export const walletMeta = (id: string | null | undefined) =>
  WALLETS.find((w) => w.id === id) ?? WALLETS[0];

/** The wallet's name in the page's language. */
export const walletLabel = (w: WalletMeta, lang: Lang) => (lang === "en" ? w.labelEn : w.label);
