import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { bn, money } from "@/lib/format";
import { phoneFromEmail } from "@/lib/phone";
import { getSettings } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { userContact, userName } from "@/lib/user";
import AccountClient from "./AccountClient";

export default function AccountPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const settings = await getSettings(supabase).catch(() => null);

  const phone = phoneFromEmail(user?.email ?? "");

  return (
    <AccountClient
      name={userName(user)}
      contact={userContact(user)}
      method={phone ? "ফোন নম্বর দিয়ে লগইন" : user?.app_metadata?.provider === "google" ? "Google দিয়ে লগইন" : "ইমেইল দিয়ে লগইন"}
      budgetText={settings?.monthlyBudget ? money(settings.monthlyBudget) : "দেওয়া নেই"}
      salaryText={
        settings?.salaryAmount && settings.salaryDay
          ? `${money(settings.salaryAmount)} · প্রতি মাসের ${bn(settings.salaryDay)} তারিখে`
          : "চালু নেই"
      }
    />
  );
}
