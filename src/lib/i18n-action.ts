import { cookies } from "next/headers";
import { DEFAULT_LANG, isLang, LANG_COOKIE, tFor, type Lang, type T } from "./i18n";

/** The user's language from the cookie, for Server Actions and Route Handlers. */
export async function actionLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
}

export async function actionT(): Promise<T> {
  return tFor(await actionLang());
}
