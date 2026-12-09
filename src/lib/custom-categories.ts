import { cache } from "react";
import { catalogFor, type Catalog, type CustomCategory, type Kind } from "./categories";
import { missingColumn } from "./queries";
import { createClient } from "./supabase/server";

type Row = {
  id: string;
  name: string;
  kind: Kind;
  color: string;
  icon: string | null;
  group_id: string | null;
  subs: unknown;
  custom: boolean;
  hidden?: boolean;
};

const subsOf = (value: unknown): CustomCategory["subs"] =>
  Array.isArray(value)
    ? value
        .filter(
          (s): s is { id: string; name: string; hidden?: unknown } =>
            !!s && typeof s === "object" && typeof s.id === "string" && typeof s.name === "string",
        )
        .map((s) => (s.hidden === true ? { id: s.id, name: s.name, hidden: true } : { id: s.id, name: s.name }))
    : [];

/**
 * The user's own categories, plus the types added to the app's categories, once per request. Empty until the custom-categories
 * migration has run, so the app keeps working without it.
 */
export const getCustomCategories = cache(async (): Promise<CustomCategory[]> => {
  const supabase = await createClient();
  const read = (cols: string) => supabase.from("categories").select(cols).order("created_at");
  let { data, error } = await read("id, name, kind, color, icon, group_id, subs, custom, hidden");
  // Before the hidden-categories migration, read without that column.
  if (error && missingColumn(error, "hidden")) ({ data, error } = await read("id, name, kind, color, icon, group_id, subs, custom"));
  if (error) {
    if (missingColumn(error, "custom") || missingColumn(error, "icon")) return [];
    throw new Error(error.message);
  }
  // Rows of the app's own categories come along only when the user changed their types or hid them.
  return ((data ?? []) as unknown as Row[]).filter((r) => r.custom || r.hidden || subsOf(r.subs).length > 0).map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    color: r.color,
    icon: r.icon ?? "layers",
    group: r.group_id ?? "",
    subs: subsOf(r.subs),
    ...(r.hidden ? { hidden: true } : {}),
  }));
});

/** The app's categories plus the user's own, once per request. */
export const getCatalog = cache(async (): Promise<Catalog> => catalogFor(await getCustomCategories()));
