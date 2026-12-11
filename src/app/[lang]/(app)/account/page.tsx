import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { bn, money } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { tFor } from "@/lib/i18n";
import { phoneFromEmail } from "@/lib/phone";
import { getSettings } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";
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
  const lang = await getLang();
  const t = tFor(lang);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const settings = await getSettings(supabase).catch(() => null);

  const phone = phoneFromEmail(user?.email ?? "");
  // A phone account's recovery email: null for other accounts (they reset by their own email).
  let recovery: { email: string | null } | null = null;
  if (phone && user) {
    const admin = createAdminClient();
    const { data } = admin
      ? await admin.from("account_recovery").select("email, verified_at").eq("user_id", user.id).maybeSingle()
      : { data: null };
    recovery = { email: data?.verified_at ? (data.email as string) : null };
  }

  return (
    <AccountClient
      recovery={recovery}
      name={userName(user)}
      contact={userContact(user)}
      method={
        phone
          ? t("ফোন নম্বর দিয়ে লগইন", "Signed in with phone")
          : user?.app_metadata?.provider === "google"
            ? t("Google দিয়ে লগইন", "Signed in with Google")
            : t("ইমেইল দিয়ে লগইন", "Signed in with email")
      }
      budgetText={settings?.monthlyBudget ? money(settings.monthlyBudget) : t("দেওয়া নেই", "Not set")}
      salaryText={
        settings?.salaryAmount && settings.salaryDay
          ? t(
              `${money(settings.salaryAmount)} · প্রতি মাসের ${bn(settings.salaryDay)} তারিখে`,
              `${money(settings.salaryAmount)} · on day ${settings.salaryDay} of each month`,
            )
          : t("চালু নেই", "Off")
      }
    />
  );
}
