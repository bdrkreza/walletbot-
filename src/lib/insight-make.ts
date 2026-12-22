import { tFor, type Lang } from "./i18n";
import { aiLines, factsForAi, insightFacts, MIN_ENTRIES, plainLines, type InsightFacts, type SpendRow } from "./insights";
import { generateText } from "./parse";

export interface MadeInsight {
  facts: InsightFacts;
  lines: string[];
  byAi: boolean;
}

const SYSTEM: Record<Lang, string> = {
  bn: "তুমি একটি বাংলাদেশি হিসাব-রাখার অ্যাপের বন্ধুসুলভ আর্থিক সহকারী। দেওয়া খরচের হিসাব (টাকায়) দেখে ঠিক ২টি বা ৩টি ছোট লাইন লেখো, প্রতিটি '• ' দিয়ে শুরু: কোন খাতে খরচ বেড়েছে বা কমেছে (সংখ্যাসহ), আর একটি সহজ, করা যায় এমন পরামর্শ। বাজেট থাকলে দিনে কত খরচ করা যায় বলো। শুধু দেওয়া সংখ্যা ব্যবহার করো, কোনো সংখ্যা বানাবে না, শতাংশ নিজে হিসাব করবে না (changePercent ব্যবহার করো)। প্রতিটি লাইন ১০০ অক্ষরের মধ্যে, সহজ বাংলায়, টাকা '৳' দিয়ে। শিরোনাম বা ভূমিকা নয়।",
  en: "You are a friendly personal-finance helper in a Bangladeshi money-tracking app. From the spending figures given (in taka), write exactly 2 or 3 short lines, each starting with '• ': which categories rose or fell (with the figures), and one simple, doable tip. If there is a budget, say how much can be spent a day. Use only the figures given; never invent numbers or work out percentages yourself (use changePercent). Each line under 100 characters, plain words, amounts with '৳'. No heading or preamble.",
};

/**
 * The week's advice for these expenses: the AI's words when it may be asked (`ai`) and answers,
 * else the same from the figures alone. Null when there are too few expenses to say anything.
 */
export async function makeInsight(rows: SpendRow[], today: string, monthlyBudget: number | null, lang: Lang, ai: boolean): Promise<MadeInsight | null> {
  const facts = insightFacts(rows, today, monthlyBudget);
  if (facts.count < MIN_ENTRIES) return null;
  if (ai) {
    try {
      const lines = aiLines(await generateText(SYSTEM[lang], JSON.stringify(factsForAi(facts, lang))));
      if (lines.length >= 1) return { facts, lines, byAi: true };
    } catch (error) {
      console.error("insight AI failed", error instanceof Error ? error.message : error);
    }
  }
  const lines = plainLines(facts, tFor(lang), lang);
  return lines.length ? { facts, lines, byAi: false } : null;
}
