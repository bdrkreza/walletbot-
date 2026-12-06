import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { colorFor } from "@/lib/categories";
import { currentMonth, todayDhaka } from "@/lib/format";
import { getTransactions } from "@/lib/queries";
import VoiceClient, { type TodayRow } from "./VoiceClient";

const WEEKDAYS: Record<string, string> = {
  Sun: "রবিবার",
  Mon: "সোমবার",
  Tue: "মঙ্গলবার",
  Wed: "বুধবার",
  Thu: "বৃহস্পতিবার",
  Fri: "শুক্রবার",
  Sat: "শনিবার",
};
const MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const bnDigits = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

function dateLabel(today: string) {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", weekday: "short" }).format(
    new Date(),
  );
  const [, m, d] = today.split("-").map(Number);
  return `${WEEKDAYS[weekday] ?? ""}, ${bnDigits(String(d))} ${MONTHS[m - 1]}`;
}

export default function VoicePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Voice />
    </Suspense>
  );
}

async function Voice() {
  // createClient() marks the rest as request-time work; the clock must be read after it.
  const supabase = await createClient();
  const today = todayDhaka();

  let rows: TodayRow[] = [];
  try {
    const month = await getTransactions(supabase, currentMonth());
    rows = month
      .filter((r) => r.occurred_on === today)
      .map((r) => {
        const name = r.category?.name ?? "অন্যান্য";
        return { id: r.id, kind: r.kind, amount: r.amount, note: r.note, category: name, color: colorFor(name) };
      });
  } catch (error) {
    console.error("today's entries load failed", error);
  }

  return <VoiceClient dateLabel={dateLabel(today)} rows={rows} />;
}
