"use client";

import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";
import { BASE_CATALOG, catalogFor, type Catalog, type CustomCategory } from "@/lib/categories";

interface CatalogState {
  custom: Promise<CustomCategory[]>;
  /** Made or changed in this visit, maybe not yet in the server's list. */
  added: CustomCategory[];
  add: (c: CustomCategory) => void;
  forget: (id: string) => void;
}

const CatalogContext = createContext<CatalogState | null>(null);

/** Shares the user's own categories, read once on the server, with every client screen. */
export function CatalogProvider({ custom, children }: { custom: Promise<CustomCategory[]>; children: ReactNode }) {
  const [added, setAdded] = useState<CustomCategory[]>([]);
  const add = useCallback((c: CustomCategory) => setAdded((list) => [...list.filter((x) => x.id !== c.id), c]), []);
  const forget = useCallback((id: string) => setAdded((list) => list.filter((x) => x.id !== id)), []);
  const value = useMemo(() => ({ custom, added, add, forget }), [custom, added, add, forget]);
  return <CatalogContext value={value}>{children}</CatalogContext>;
}

/**
 * The app's categories plus the user's own. Suspends until the server's list arrives,
 * so call it inside a Suspense boundary.
 */
export function useCatalog(): Catalog {
  const ctx = use(CatalogContext);
  const server = ctx ? use(ctx.custom) : null;
  const added = ctx?.added;
  return useMemo(() => {
    if (!server) return BASE_CATALOG;
    if (!added?.length) return catalogFor(server);
    // A row changed in this visit (say, a renamed type) wins over the server's older copy.
    const merged = server.map((s) => added.find((a) => a.id === s.id) ?? s);
    const fresh = added.filter((a) => !server.some((s) => s.id === a.id));
    return catalogFor([...merged, ...fresh]);
  }, [server, added]);
}

const noop = () => {};

/** Puts a category the user just made into the catalog before the server's list catches up. */
export function useAddToCatalog() {
  return use(CatalogContext)?.add ?? noop;
}

/** Drops a deleted category that was made in this visit. */
export function useForgetCategory() {
  return use(CatalogContext)?.forget ?? noop;
}
