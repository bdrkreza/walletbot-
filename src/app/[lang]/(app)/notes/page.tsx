import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import NotesClient, { type Note } from "./NotesClient";

export default function NotesPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="notes" />}>
      <Notes />
    </Suspense>
  );
}

async function Notes() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notes")
    .select("id, title, body, done_at, created_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error && !missingTable(error)) throw new Error(error.message);
  const notes: Note[] = (data ?? []).map((n) => ({
    id: n.id as string,
    title: n.title as string,
    body: n.body as string,
    doneAt: (n.done_at as string | null) ?? null,
    createdAt: n.created_at as string,
    updatedAt: n.updated_at as string,
  }));
  return <NotesClient notes={notes} missing={!!error} today={todayDhaka()} />;
}
