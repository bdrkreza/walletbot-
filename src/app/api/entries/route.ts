import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { colorFor } from "@/lib/categories";
import type { ParsedEntry } from "@/lib/parse";
import { missingWallet } from "@/lib/queries";
import { isWallet } from "@/lib/wallets";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TYPES = ["expense", "income", "debt_lent", "debt_borrowed"];

function valid(e: ParsedEntry) {
  return (
    TYPES.includes(e.type) &&
    typeof e.amount === "number" &&
    e.amount > 0 &&
    e.amount < 1e9 &&
    typeof e.category === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.date)
  );
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const entries: ParsedEntry[] = Array.isArray(body?.entries) ? body.entries : [];
  const source: "text" | "voice" = body?.source === "voice" ? "voice" : "text";
  const rawText: string | null = typeof body?.rawText === "string" ? body.rawText : null;

  if (entries.length === 0 || entries.length > 20 || !entries.every(valid)) {
    return NextResponse.json({ error: "invalid_entries" }, { status: 400 });
  }

  const saved = { transactions: [] as string[], debts: [] as string[] };

  for (const e of entries) {
    if (e.type === "debt_lent" || e.type === "debt_borrowed") {
      const { data: debt, error } = await supabase.from("debts").insert({
        person: e.person?.trim() || "অজানা",
        direction: e.type === "debt_lent" ? "lent" : "borrowed",
        amount: e.amount,
        note: e.note,
        occurred_on: e.date,
      }).select("id").single();
      if (error) return NextResponse.json({ error: "save_failed" }, { status: 500 });
      saved.debts.push(debt.id as string);
      continue;
    }

    const category = e.category.trim() || "অন্যান্য";
    const { data: cat, error: catError } = await supabase
      .from("categories")
      .upsert(
        { name: category, kind: e.type, color: colorFor(category) },
        { onConflict: "user_id,name" },
      )
      .select("id")
      .single();
    if (catError) return NextResponse.json({ error: "save_failed" }, { status: 500 });

    const row = {
      category_id: cat.id,
      kind: e.type,
      amount: e.amount,
      note: e.note,
      source,
      raw_text: rawText,
      occurred_on: e.date,
    };
    const insert = (values: object) => supabase.from("transactions").insert(values).select("id").single();
    let { data: tx, error } = await insert({ ...row, wallet: isWallet(e.wallet) ? e.wallet : "cash" });
    // Wallet migration not applied yet: save without it.
    if (missingWallet(error)) ({ data: tx, error } = await insert(row));
    if (error || !tx) return NextResponse.json({ error: "save_failed" }, { status: 500 });
    saved.transactions.push(tx.id as string);
  }

  // Mark the chat card as saved so it stays saved after a reload (best effort).
  const messageId = typeof body?.messageId === "string" ? body.messageId : null;
  if (messageId && UUID.test(messageId)) {
    await supabase
      .from("chat_messages")
      .update({ status: "saved" })
      .eq("id", messageId)
      .eq("kind", "entries");
  }

  return NextResponse.json({ saved: entries.length, ids: saved });
}
