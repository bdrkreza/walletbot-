import type { SupabaseClient } from "@supabase/supabase-js";
import type { ParsedEntry } from "./parse";
import { getOpenDebts } from "./queries";

/**
 * The AI chat's short memory: the last few turns, so "৫০০" can answer "কত টাকা?" and
 * "না, ৬০০ ছিল" can fix the card still waiting. Only recent turns count: a question from
 * this morning shouldn't turn a new message tonight into its answer.
 */
const WINDOW_MS = 20 * 60 * 1000;
const TURNS = 6;
/** Each turn is cut to this, so a pasted SMS in history can't crowd out the new message. */
const TURN_MAX = 300;

export interface ChatContext {
  /** The turns written out for the AI, oldest first; "" when there are none. */
  text: string;
  /** The chat_messages row of the card still waiting to be confirmed, if the last card is. */
  pendingId: string | null;
}

const NONE: ChatContext = { text: "", pendingId: null };

const cut = (x: string) => (x.length > TURN_MAX ? `${x.slice(0, TURN_MAX)}…` : x);

/** One card's entries on a line each, in the fields the AI itself returns. */
function cardLines(entries: ParsedEntry[]) {
  return entries
    .slice(0, 10)
    .map(
      (e, i) =>
        `  ${i + 1}. ${e.type} ${e.amount} taka, category ${e.category}${e.subcategory ? ` [${e.subcategory}]` : ""}, ` +
        `note "${cut(e.note ?? "")}", wallet ${e.wallet ?? "none"}, date ${e.date}${e.person ? `, person ${e.person}` : ""}`,
    )
    .join("\n");
}

/** Reads the signed-in user's recent chat (row-level security keeps it to theirs). Never throws. */
export async function recentChat(supabase: SupabaseClient): Promise<ChatContext> {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, kind, text, entries, status")
    .gte("created_at", since)
    .order("seq", { ascending: false })
    .limit(TURNS);
  if (error || !data?.length) return NONE;

  const rows = [...data].reverse();
  // Only the newest card can be the one being corrected.
  const lastCard = [...rows].reverse().find((r) => r.kind === "entries");
  const pendingId = lastCard?.status === "pending" ? (lastCard.id as string) : null;

  const lines = rows.map((r) => {
    if (r.kind === "user") return `user: ${cut(String(r.text ?? ""))}`;
    if (r.kind === "bot") return `assistant: ${cut(String(r.text ?? ""))}`;
    const entries = Array.isArray(r.entries) ? (r.entries as ParsedEntry[]) : [];
    const state = r.id === pendingId ? "WAITING for the user to confirm" : r.status === "saved" ? "saved" : "cancelled";
    return `entries card (${state}):\n${cardLines(entries)}`;
  });
  return { text: lines.join("\n"), pendingId };
}

/** At most this many people's dues go to the AI: the message names one, the list just spells it. */
const DUE_PEOPLE = 30;

/**
 * The open dues, a line a person and way, for the AI ("সালমান: owes the user 500 taka"): so money
 * paid back ("সালমান ৫০০ ফেরত দিল") settles the due that is there, with the name as it is written in
 * it. "" when there are none, or they can't be read (the chat works without them). Never throws.
 */
export async function openDuesText(supabase: SupabaseClient): Promise<string> {
  try {
    const open = await getOpenDebts(supabase);
    const sums = new Map<string, number>();
    for (const d of open) {
      const key = `${d.person}\u0000${d.direction}`;
      sums.set(key, (sums.get(key) ?? 0) + d.amount);
    }
    return [...sums]
      .slice(0, DUE_PEOPLE)
      .map(([key, amount]) => {
        const [person, direction] = key.split("\u0000");
        const sum = Math.round(amount * 100) / 100;
        return `${cut(person)}: ${direction === "lent" ? `owes the user ${sum} taka` : `the user owes ${sum} taka`}`;
      })
      .join("\n");
  } catch {
    return "";
  }
}
