"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import { DEFAULT_LANG, tFor, type Lang, type T } from "@/lib/i18n";

const LangContext = createContext<Lang>(DEFAULT_LANG);

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export function useLang(): Lang {
  return use(LangContext);
}

/** `t("আজ", "Today")`: the text in the page's language. */
export function useT(): T {
  const lang = useLang();
  return useMemo(() => tFor(lang), [lang]);
}
