import type { SupabaseClient } from "@supabase/supabase-js";
import type { ParsedEntry } from "./parse";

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
