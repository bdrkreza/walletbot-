import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { bn, money } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { tFor } from "@/lib/i18n";
import { phoneFromEmail } from "@/lib/phone";
import { recoveryView, type RecoveryRow } from "@/lib/recovery";
import { getSettings } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { userContact, userName } from "@/lib/user";
import type { DeviceInfo } from "@/lib/devices";
import AccountClient, { AccountRecall, type RecoveryInfo } from "./AccountClient";

export default function AccountPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <AccountRecall>
            <PageSkeleton variant="account" />
          </AccountRecall>
        }>
        <Account />
      </Suspense>
    </PageTransition>
  );
}

async function Account() {
  const supabase = await createClient();
  const lang = await getLang();
  const t = tFor(lang);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [settings, devices] = await Promise.all([
    getSettings(supabase).catch(() => null),
    // The phones signed in to this account; empty before the migration has run.
    supabase
      .from("devices")
      .select("id, device_key, label, last_seen_at")
      .order("last_seen_at", { ascending: false })
      .limit(20)
      .then(({ data }): DeviceInfo[] => (data ?? []).map((d) => ({ id: d.id, key: d.device_key, label: d.label, seen: d.last_seen_at }))),
  ]);

  const phone = phoneFromEmail(user?.email ?? "");
  // A phone account's recovery email and any code waiting to be entered; null for other accounts
  // (they reset by their own email).
  let recovery: RecoveryInfo | null = null;
  if (phone && user) {
    const admin = createAdminClient();
    const { data } = admin
      ? await admin
          .from("account_recovery")
          .select("email, verified_at, pending_email, code_hash, code_expires_at, code_tries, code_sent_at")
          .eq("user_id", user.id)
          .maybeSingle()
      : { data: null };
    recovery = recoveryView(data as RecoveryRow | null);
  }

  return (
    <AccountClient
      recovery={recovery}
      devices={devices}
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
