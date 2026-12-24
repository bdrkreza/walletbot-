import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { shoppingData } from "../screen-data";
import ShoppingClient from "./ShoppingClient";

export default function ShoppingPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="shopping" />}>
        <ShoppingClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return shoppingData(supabase);
}
