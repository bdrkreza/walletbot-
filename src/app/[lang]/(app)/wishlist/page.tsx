import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { wishlistData } from "../screen-data";
import WishlistClient, { WishlistRecall } from "./WishlistClient";

export default function WishlistPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <WishlistRecall>
            <PageSkeleton variant="wishlist" />
          </WishlistRecall>
        }
      >
        <Wishes />
      </Suspense>
    </PageTransition>
  );
}

async function Wishes() {
  const supabase = await createClient();
  return <WishlistClient {...await wishlistData(supabase)} />;
}
