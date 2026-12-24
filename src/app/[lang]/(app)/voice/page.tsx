import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n-server";
import { voiceData } from "../screen-data";
import VoiceClient from "./VoiceClient";

export default function VoicePage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="voice" />}>
        <VoiceClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return voiceData(supabase, await getLang());
}
