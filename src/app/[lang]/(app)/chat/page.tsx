import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, todayDhaka } from "@/lib/format";
import { getChatHistory, getOpenDebts, getTransactions, type HistoryMsg } from "@/lib/queries";
import { userName } from "@/lib/user";
import ChatClient, { type ChatContext } from "./ChatClient";

export default function ChatPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="chat" />}>
        <Chat />
      </Suspense>
    </PageTransition>
  );
}

async function Chat() {
  const supabase = await createClient();
  // Only the name is needed: read from the login itself (checked here), not fetched from the
  // auth server before anything else could load.
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims ?? null;

  // A history failure (e.g. table not created yet) shouldn't take the whole chat down.
  let history: HistoryMsg[] = [];
  const context: ChatContext = { income: 0, expense: 0, todayExpense: 0, toReceive: 0, toPay: 0 };
  const [h, rows, debts] = await Promise.allSettled([
    getChatHistory(supabase),
    getTransactions(supabase, currentMonth()),
    getOpenDebts(supabase),
  ]);
  if (h.status === "fulfilled") history = h.value;
  else console.error("chat history load failed", h.reason);
  if (rows.status === "fulfilled") {
    const today = todayDhaka();
    for (const r of rows.value) {
      context[r.kind] += r.amount;
      if (r.kind === "expense" && r.occurred_on === today) context.todayExpense += r.amount;
    }
  }
  if (debts.status === "fulfilled") {
    for (const d of debts.value) context[d.direction === "lent" ? "toReceive" : "toPay"] += d.amount;
  }

  return (
    <ChatClient
      name={userName(user)}
      history={history}
      context={context}
    />
  );
}
