import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { shoppingData } from "../screen-data";
import ShoppingClient, { ShoppingRecall } from "./ShoppingClient";

export default function ShoppingPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <ShoppingRecall>
            <PageSkeleton variant="shopping" />
          </ShoppingRecall>
        }
      >
        <Shopping />
      </Suspense>
    </PageTransition>
  );
}

async function Shopping() {
  const supabase = await createClient();
  return <ShoppingClient {...await shoppingData(supabase)} />;
}
