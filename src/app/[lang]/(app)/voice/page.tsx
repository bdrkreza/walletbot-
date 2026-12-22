import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n-server";
import { voiceData } from "../screen-data";
import VoiceClient, { VoiceRecall } from "./VoiceClient";

export default function VoicePage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <VoiceRecall>
            <PageSkeleton variant="voice" />
          </VoiceRecall>
        }
      >
        <Voice />
      </Suspense>
    </PageTransition>
  );
}

async function Voice() {
  const supabase = await createClient();
  return <VoiceClient {...await voiceData(supabase, await getLang())} />;
}
