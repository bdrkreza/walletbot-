import { saveBudget, saveMonthlyBudget, saveSalary } from "@/app/[lang]/(app)/budget/actions";
import { deleteEvent, saveEvent } from "@/app/[lang]/(app)/events/actions";
import { addToGoal, deleteGoal, saveGoal } from "@/app/[lang]/(app)/goals/actions";
import { deleteInstallment, payInstallment, saveInstallment } from "@/app/[lang]/(app)/emi/actions";
import { deleteRecurring, saveRecurring, setRecurringActive } from "@/app/[lang]/(app)/recurring/actions";
import { setWalletBalances } from "@/app/[lang]/(app)/wallet-actions";
import { deleteAsset, saveAsset, saveMetalRates } from "@/app/[lang]/(app)/worth/actions";
import { deleteDeposit, saveDeposit } from "@/app/[lang]/(app)/deposits/actions";
import { deleteChallenge, markWeek, saveChallenge } from "@/app/[lang]/(app)/challenges/actions";
import { clearBought, deleteShoppingItem, saveShoppingItem, setBought } from "@/app/[lang]/(app)/shopping/actions";
import { deleteRemittance, saveRemittance } from "@/app/[lang]/(app)/remittance/actions";
import { addLedgerEntry, deleteLedgerEntry } from "@/app/[lang]/(app)/family/actions";
import { deleteWarranty, saveWarranty } from "@/app/[lang]/(app)/warranty/actions";
import { decideWish, deleteWish, saveWish } from "@/app/[lang]/(app)/wishlist/actions";
import { deleteReading, saveReading } from "@/app/[lang]/(app)/power/actions";
import { deleteTrip, endTrip, reopenTrip, saveTrip } from "@/app/[lang]/(app)/trip/actions";
import { deleteBizEntry, saveBizEntry } from "@/app/[lang]/(app)/business/actions";

/**
 * The changes on the other screens (budgets, salary, wallets' balances, repeating entries, goals,
 * installments, occasions, assets, savings schemes, challenges, the shopping list, remittances, the shared ledger's entries, warranties, the wish list, meter readings, trips, the business book) that can be made without a connection: kept on the phone as
 * an "action" item (lib/offline-queue) with the action's name and what it was given, and made once
 * back online, by the app (components/OfflineSync) or the service worker (/api/offline-sync). Each
 * checks what it is given again, as always.
 * - A new one carries an id made on the phone (`clientId`), so sending it twice saves it once.
 * - Money put into a goal and an installment paid carry what the phone saw (the goal's amount, the
 *   count paid), so a second send, or a change made elsewhere meanwhile, adds nothing twice.
 * - Setting a value (a budget, a balance, an edit) is made as it was typed: the last one wins.
 * Categories and splitting a bill still need a connection: what they make is used at once.
 */
export const OFFLINE_ACTIONS = {
  saveBudget,
  saveMonthlyBudget,
  saveSalary,
  setWalletBalances,
  saveRecurring,
  setRecurringActive,
  deleteRecurring,
  saveGoal,
  addToGoal,
  deleteGoal,
  saveInstallment,
  payInstallment,
  deleteInstallment,
  saveEvent,
  deleteEvent,
  saveAsset,
  deleteAsset,
  saveDeposit,
  deleteDeposit,
  saveChallenge,
  markWeek,
  deleteChallenge,
  saveShoppingItem,
  setBought,
  deleteShoppingItem,
  clearBought,
  saveRemittance,
  deleteRemittance,
  addLedgerEntry,
  deleteLedgerEntry,
  saveWarranty,
  deleteWarranty,
  saveWish,
  decideWish,
  deleteWish,
  saveReading,
  deleteReading,
  saveMetalRates,
  saveTrip,
  endTrip,
  reopenTrip,
  deleteTrip,
  saveBizEntry,
  deleteBizEntry,
};

export type OfflineActionName = keyof typeof OFFLINE_ACTIONS;

/** Those that add something new: their first argument gets the phone-made id. */
export const CREATES: ReadonlySet<OfflineActionName> = new Set(["saveRecurring", "saveGoal", "saveInstallment", "saveEvent", "saveAsset", "saveDeposit", "saveChallenge", "saveShoppingItem", "saveRemittance", "addLedgerEntry", "saveWarranty", "saveWish", "saveReading", "saveTrip", "saveBizEntry"]);

/** The action of that name, or null for anything else (a name from the phone is checked). */
export function offlineAction(name: unknown): ((...args: unknown[]) => Promise<{ ok: boolean; message: string; retry?: boolean; conflict?: boolean }>) | null {
  return typeof name === "string" && Object.hasOwn(OFFLINE_ACTIONS, name)
    ? (OFFLINE_ACTIONS[name as OfflineActionName] as unknown as (...args: unknown[]) => Promise<{ ok: boolean; message: string }>)
    : null;
}
