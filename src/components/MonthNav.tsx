import Link from "next/link";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/format";

export default function MonthNav({
  month,
  basePath,
  extra = "",
}: {
  month: string;
  basePath: string;
  extra?: string;
}) {
  const href = (m: string) => `${basePath}?m=${m}${extra}`;
  const isCurrent = month === currentMonth();

  const arrow =
    "flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card";

  return (
    <div className="flex items-center justify-between">
      <Link href={href(shiftMonth(month, -1))} aria-label="আগের মাস" className={arrow}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </Link>
      <h1 className="text-lg font-bold">{monthLabel(month)}</h1>
      {isCurrent ? (
        <span className={`${arrow} opacity-30`} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      ) : (
        <Link href={href(shiftMonth(month, 1))} aria-label="পরের মাস" className={arrow}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      )}
    </div>
  );
}
