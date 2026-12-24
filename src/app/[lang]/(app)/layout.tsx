import { Suspense, type ReactNode } from "react";
import AppHeader from "@/components/AppHeader";
import AppLock from "@/components/AppLock";
import AppUIProvider from "@/components/AppUI";
import AutoSalary from "@/components/AutoSalary";
import BottomNav from "@/components/BottomNav";
import DeviceCheck from "@/components/DeviceCheck";
import LiveRefresh from "@/components/LiveRefresh";
import WarmScreens from "@/components/WarmScreens";
import { CatalogProvider } from "@/components/CatalogProvider";
import { getCustomCategories } from "@/lib/custom-categories";
import { HeaderFallback } from "@/components/HeaderBar";
import InstallPrompt from "@/components/InstallPrompt";
import NavSync from "@/components/NavSync";
import OfflineSync from "@/components/OfflineSync";
import PhoneFrameBar from "@/components/PhoneFrameBar";
import PrivacyBlur from "@/components/PrivacyBlur";
import PullToRefresh from "@/components/PullToRefresh";
import ScrollMemory from "@/components/ScrollMemory";
import SilentUpdate, { UpdatedNote } from "@/components/SilentUpdate";
import ViewportFit from "@/components/ViewportFit";
import { StableRouter } from "@/lib/stable-router";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    // Phones: pinned to the screen, so a drag on the header or nav can't move the whole page,
    // and kept above the keyboard on iPhone too (ViewportFit sets --vv-top and --vv-height).
    // It glides, rather than snaps, up over the keyboard (--vv-ease, set only while shrinking).
    <div className="fixed inset-x-0 top-(--vv-top,0px) flex h-(--vv-height,100%) transition-[top,height] duration-(--vv-ease,0ms) ease-out items-center justify-center sm:static sm:h-auto sm:min-h-dvh sm:px-4 sm:py-5">
      {/* Full screen on phones, a phone frame on tablets and desktops. */}
      <div data-app-shell className="relative flex h-full w-full flex-col overflow-hidden bg-shell sm:h-212.5 sm:max-h-[92vh] sm:w-105 sm:rounded-[2.6rem] sm:border-8 sm:border-slate-900 sm:shadow-2xl">
        {/* The user's own categories: started here, read behind each screen's Suspense. */}
        <ViewportFit />
        <StableRouter>
        <CatalogProvider custom={getCustomCategories()}>
          <AppUIProvider>
            <PhoneFrameBar />
            <OfflineSync />
            <SilentUpdate />
            <UpdatedNote />
            <Suspense fallback={<HeaderFallback />}>
              <AppHeader />
            </Suspense>
            <main data-pull className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-y-contain">{children}</main>
            <PullToRefresh />
            <ScrollMemory />
            <PrivacyBlur />
            <BottomNav />
            {/* The bar saved to the account, for when it was arranged on another phone. */}
            <Suspense fallback={null}>
              <NavSync />
            </Suspense>
            <AutoSalary />
            <DeviceCheck />
            <LiveRefresh />
            <WarmScreens />
            <InstallPrompt />
            <AppLock />
          </AppUIProvider>
        </CatalogProvider>
        </StableRouter>
      </div>
    </div>
  );
}
