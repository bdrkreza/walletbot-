/**
 * The word typed to confirm deleting the account: "মুছে ফেলুন" in Bangla, "DELETE" in English.
 * Either is taken in either language, with spaces around and the case of DELETE not minded.
 */
export const DELETE_WORD = { bn: "মুছে ফেলুন", en: "DELETE" } as const;

export function isDeleteWord(typed: unknown): boolean {
  const v = String(typed ?? "").trim().replace(/\s+/g, " ");
  return v === DELETE_WORD.bn || v.toUpperCase() === DELETE_WORD.en;
}
