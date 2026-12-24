import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { chatData } from "../screen-data";
import ChatClient from "./ChatClient";

export default function ChatPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="chat" />}>
        <ChatClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return chatData(supabase);
}
