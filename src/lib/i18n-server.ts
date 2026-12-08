import { lang } from "next/root-params";
import { DEFAULT_LANG, isLang, tFor, type Lang, type T } from "./i18n";

/** The page's language, from its /[lang] route segment. Server Components only. */
export async function getLang(): Promise<Lang> {
  const value = await lang();
  return isLang(value) ? value : DEFAULT_LANG;
}

export async function getT(): Promise<T> {
  return tFor(await getLang());
}
