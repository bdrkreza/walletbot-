import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getChatHistory, type HistoryMsg } from "@/lib/queries";
import ChatClient from "./ChatClient";

async function Chat() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // A history failure (e.g. table not created yet) shouldn't take the whole chat down.
  let history: HistoryMsg[] = [];
  try {
    history = await getChatHistory(supabase);
  } catch (error) {
    console.error("chat history load failed", error);
  }

  return (
    <ChatClient name={user?.user_metadata?.full_name ?? "WalletBot"} history={history} />
  );
}

export default function Home() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Chat />
    </Suspense>
  );
}
