import type { SupabaseClient } from "@supabase/supabase-js";
import { money } from "./format";
import { tFor, type Lang } from "./i18n";
import { getWalletTotals, lowWallets } from "./queries";
import { walletLabel, walletMeta } from "./wallets";

/** After money left these wallets: a warning for each that is now under its low-balance amount. */
export async function lowBalanceWarnings(supabase: SupabaseClient, wallets: string[], lang: Lang): Promise<string[]> {
  if (wallets.length === 0) return [];
  const t = tFor(lang);
  const low = lowWallets(await getWalletTotals(supabase)).filter((l) => wallets.includes(l.wallet));
  return low.map((l) => {
    const name = walletLabel(walletMeta(l.wallet), lang);
    return t(`${name}-এ মাত্র ${money(l.balance)} আছে`, `Only ${money(l.balance)} left in ${name}`);
  });
}
