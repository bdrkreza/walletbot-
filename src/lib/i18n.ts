/*
 * The app's two languages. Text is written in place as a pair, Bangla first:
 *
 *   t("আজ", "Today")
 *
 * Client components get `t` from useT() (components/LangProvider), Server Components
 * from getT() (lib/i18n-server), Server Actions and Route Handlers from actionT() (lib/i18n-action).
 */

export const LANGS = ["bn", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "bn";

/** Cookie holding the chosen language; the proxy routes each request by it. */
export const LANG_COOKIE = "lang";

export const isLang = (value: unknown): value is Lang => value === "bn" || value === "en";

export type T = (bn: string, en: string) => string;

export const tFor = (lang: Lang): T => (lang === "en" ? (_bn, en) => en : (bn) => bn);
