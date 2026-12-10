/**
 * Tags: words starting with # in an entry's note ("বাজার #ঈদ", "hotel #coxsbazar").
 * They group entries across categories, such as everything spent on one trip.
 */

/** A tag's letters: any script (Bangla vowel signs included), digits and _. */
const TAG = /#([\p{L}\p{M}\p{N}_]+)/gu;

/** The tags in a note, lower case, without the #, each once. */
export function tagsIn(note: string | null | undefined): string[] {
  if (!note) return [];
  return [...new Set([...note.matchAll(TAG)].map((m) => m[1].toLowerCase()))];
}

/** "#ঈদ" as typed in search: the tag, or null when the text is not a single tag. */
export function tagQuery(query: string): string | null {
  const m = /^#([\p{L}\p{M}\p{N}_]+)$/u.exec(query.trim());
  return m ? m[1].toLowerCase() : null;
}

export interface TagTotal {
  tag: string;
  count: number;
  spent: number;
  received: number;
}

/** Every tag in these entries with how much was spent and received under it, most spent first. */
export function tagTotals(rows: { note: string | null; kind: string; amount: number }[]): TagTotal[] {
  const by = new Map<string, TagTotal>();
  for (const r of rows) {
    for (const tag of tagsIn(r.note)) {
      const t = by.get(tag) ?? { tag, count: 0, spent: 0, received: 0 };
      t.count++;
      if (r.kind === "income") t.received += r.amount;
      else if (r.kind === "expense") t.spent += r.amount;
      by.set(tag, t);
    }
  }
  return [...by.values()].sort((a, b) => b.spent - a.spent || b.count - a.count);
}
