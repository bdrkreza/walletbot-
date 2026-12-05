export default function PageSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4 px-5 py-5" aria-busy="true">
      <div className="h-11 rounded-full bg-line" />
      <div className="h-36 rounded-[28px] bg-line" />
      <div className="h-48 rounded-3xl bg-line" />
      <span className="sr-only">লোড হচ্ছে…</span>
    </div>
  );
}
