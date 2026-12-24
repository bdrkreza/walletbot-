import PageTransition from "@/components/PageTransition";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { CATEGORY_SLUGS } from "@/lib/categories";
import { getLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { categoryData } from "../../screen-data";
import CategoryDetailClient from "./CategoryDetailClient";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ m?: string }>;
};

// The app's own categories are known at build time; the user's own render on request.
export function generateStaticParams() {
  return CATEGORY_SLUGS.map((slug) => ({ slug }));
}

export default function CategoryPage(props: Props) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="category" />}>
        <CategoryDetailClient data={figures(props)} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures({ params, searchParams }: Props) {
  const [{ slug }, { m }] = await Promise.all([params, searchParams]);
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const data = await categoryData(supabase, slug, await getLang(), m);
  if (!data) notFound();
  return data;
}
