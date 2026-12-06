import type { ReactNode } from "react";
import AutoSalary from "@/components/AutoSalary";
import BottomNav from "@/components/BottomNav";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh w-full max-w-md flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      <BottomNav />
      <AutoSalary />
    </div>
  );
}
