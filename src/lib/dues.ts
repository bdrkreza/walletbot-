import type { DebtRow } from "./queries";

export type DueState = "overdue" | "today" | "soon";

/** Days ahead a pay-back date counts as coming up. */
export const SOON_DAYS = 3;

const daysUntil = (date: string, today: string) =>
  Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);

/** Where an open due stands against its pay-back date; null when it has none or it is far off. */
export function dueState(d: Pick<DebtRow, "due_on">, today: string): DueState | null {
  if (!d.due_on) return null;
  const days = daysUntil(d.due_on, today);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return days <= SOON_DAYS ? "soon" : null;
}

/** Open dues that need attention, most pressing first. */
export function dueReminders<D extends Pick<DebtRow, "due_on">>(debts: D[], today: string): (D & { state: DueState })[] {
  const rank: Record<DueState, number> = { overdue: 0, today: 1, soon: 2 };
  return debts
    .map((d) => ({ ...d, state: dueState(d, today) }))
    .filter((d): d is D & { state: DueState } => d.state !== null)
    .sort((a, b) => rank[a.state] - rank[b.state] || (a.due_on! < b.due_on! ? -1 : 1));
}
