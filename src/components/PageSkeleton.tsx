import { getT } from "@/lib/i18n-server";

export default async function PageSkeleton() {
  const t = await getT();
  return (
    <div className="flex animate-pulse flex-col gap-4 px-4 pt-3.5" aria-busy="true">
      <div className="h-44 rounded-3xl bg-slate-200/80" />
      <div className="h-28 rounded-3xl bg-slate-200/70" />
      <div className="flex gap-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 w-32 shrink-0 rounded-2xl bg-slate-200/70" />
        ))}
      </div>
      <div className="h-16 rounded-2xl bg-slate-200/60" />
      <div className="h-16 rounded-2xl bg-slate-200/60" />
      <span className="sr-only">{t("লোড হচ্ছে…", "Loading…")}</span>
    </div>
  );
}
