import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { todayDhaka } from "@/lib/format";
import { missingColumn, missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import NotesClient, { NotesRecall, type Note } from "./NotesClient";

export default function NotesPage() {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <NotesRecall>
            <PageSkeleton variant="notes" />
          </NotesRecall>
        }
      >
        <Notes />
      </Suspense>
    </PageTransition>
  );
}

const BASE = "id, title, body, done_at, created_at, updated_at";

async function Notes() {
  const supabase = await createClient();
  const read = (columns: string) => supabase.from("notes").select(columns).order("updated_at", { ascending: false }).limit(1000);
  // Folder colours the user picked; none before their migration has run.
  const colorsRead = supabase.from("note_folder_colors").select("name, color");
  let { data, error } = await read(`${BASE}, folder, deleted_at`);
  // Before the folders migration has run: the notes without folders or "সম্প্রতি মোছা".
  const ready = !(error && (missingColumn(error, "folder") || missingColumn(error, "deleted_at")));
  if (!ready) ({ data, error } = await read(BASE));
  if (error && !missingTable(error)) throw new Error(error.message);
  const notes: Note[] = ((data ?? []) as unknown as Record<string, unknown>[]).map((n) => ({
    id: n.id as string,
    title: n.title as string,
    body: n.body as string,
    folder: (n.folder as string | undefined) ?? "",
    doneAt: (n.done_at as string | null) ?? null,
    deletedAt: (n.deleted_at as string | null | undefined) ?? null,
    createdAt: n.created_at as string,
    updatedAt: n.updated_at as string,
  }));
  const { data: colorRows } = await colorsRead;
  const colors = Object.fromEntries(((colorRows ?? []) as { name: string; color: string }[]).map((r) => [r.name, r.color]));
  return <NotesClient notes={notes} colors={colors} missing={!!error} ready={ready} today={todayDhaka()} />;
}
