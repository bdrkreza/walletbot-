import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { chatData } from "../screen-data";
import ChatClient, { ChatRecall } from "./ChatClient";

export default function ChatPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <ChatRecall>
            <PageSkeleton variant="chat" />
          </ChatRecall>
        }
      >
        <Chat />
      </Suspense>
    </PageTransition>
  );
}

async function Chat() {
  const supabase = await createClient();
  return <ChatClient {...await chatData(supabase)} />;
}
