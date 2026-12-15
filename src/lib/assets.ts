/** The kinds of thing a person owns besides the money in their wallets (table `assets`). */
export const ASSET_KINDS = ["savings", "gold", "property", "other"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];
