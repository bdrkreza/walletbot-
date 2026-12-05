import Anthropic from "@anthropic-ai/sdk";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "./categories";

export type EntryType = "expense" | "income" | "debt_lent" | "debt_borrowed";

export interface ParsedEntry {
  type: EntryType;
  amount: number;
  category: string;
  note: string;
  person: string | null;
  date: string; // YYYY-MM-DD
}

export interface ParseResult {
  entries: ParsedEntry[];
  reply: string;
}

// Opus 5.5 is the default. Set ANTHROPIC_MODEL=claude-haiku-5-5 for a much cheaper parser.
const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

const SYSTEM = `You are the entry parser for WalletBot, a personal accounting app for Bangladeshi users.
The user writes or speaks (voice transcripts) in Bangla, Banglish (Bangla in English letters), or English.
Turn their message into structured accounting entries.

Rules:
- One message can hold several entries ("bazar 500, rickshaw 60" is two entries).
- type: "expense" (money spent), "income" (money received: salary, gift, sales), "debt_lent" (user gave someone a loan, they will get it back), "debt_borrowed" (user took a loan, must repay).
- amount: a positive number in taka. Understand Bangla digits (০-৯), words (পাঁচশো = 500, দেড় হাজার = 1500, দশ টাকা = 10) and shorthand (5k = 5000).
- category: for expense pick one of: ${EXPENSE_CATEGORIES.join(", ")}. For income pick one of: ${INCOME_CATEGORIES.join(", ")}. For debts use "ধার".
- note: a very short Bangla label for the entry (e.g. "রিকশা ভাড়া").
- person: the other person's name for debts, otherwise null.
- date: YYYY-MM-DD. Resolve "আজ", "কাল" (yesterday when it is past tense, e.g. কাল খরচ করেছি), "গতকাল", "পরশু" relative to today's date given in the message. Default to today.
- If the message is not about money (greeting, question, unclear amount), return no entries and ask a short clarifying question in Bangla.
- reply: one short friendly sentence in Bangla confirming what you understood. Never invent amounts the user did not say.`;

const SCHEMA = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: ["expense", "income", "debt_lent", "debt_borrowed"],
          },
          amount: { type: "number" },
          category: { type: "string" },
          note: { type: "string" },
          person: { type: ["string", "null"] },
          date: { type: "string" },
        },
        required: ["type", "amount", "category", "note", "person", "date"],
        additionalProperties: false,
      },
    },
    reply: { type: "string" },
  },
  required: ["entries", "reply"],
  additionalProperties: false,
} as const;

const client = new Anthropic();

function isValidEntry(e: ParsedEntry): boolean {
  return (
    ["expense", "income", "debt_lent", "debt_borrowed"].includes(e.type) &&
    Number.isFinite(e.amount) &&
    e.amount > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date)
  );
}

export async function parseEntries(text: string, today: string): Promise<ParseResult> {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: {
      effort: "low",
      format: { type: "json_schema", schema: SCHEMA },
    },
    messages: [{ role: "user", content: `Today's date: ${today}\n\nMessage: ${text}` }],
  });

  if (response.stop_reason === "refusal") {
    return { entries: [], reply: "দুঃখিত, এই মেসেজটি বুঝতে পারলাম না। আবার লিখুন।" };
  }

  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("Empty response from model");
  }

  const parsed = JSON.parse(block.text) as ParseResult;
  return {
    entries: parsed.entries.filter(isValidEntry),
    reply: parsed.reply,
  };
}
