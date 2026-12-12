import type { Lang } from "./i18n";
import { bn } from "./format";

/**
 * Stand-in names for people in a split bill whose names weren't given ("বন্ধু ১", "Friend 2").
 * Their part is owed like anyone's; the name can be changed later on the due itself.
 */
export const standInName = (n: number, lang: Lang) => (lang === "en" ? `Friend ${n}` : `বন্ধু ${bn(n)}`);

/** True for a stand-in name, in either language: not offered again as a known person. */
export const isStandIn = (name: string) => /^(বন্ধু|Friend) [০-৯0-9]+$/.test(name);
