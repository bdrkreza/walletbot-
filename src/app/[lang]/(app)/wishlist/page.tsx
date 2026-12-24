import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { wishlistData } from "../screen-data";
import WishlistClient from "./WishlistClient";

export default function WishlistPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="wishlist" />}>
        <WishlistClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return wishlistData(supabase);
}
