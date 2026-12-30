import { Suspense } from "react";

import { LocalizedQuickAdd } from "@/components/quick-add/localized-quick-add";
import { QuickAddFallback } from "@/components/quick-add/quick-add-fallback";
import { AppHeader } from "@/components/shell/app-header";
import { LocalizedAppHeader } from "@/components/shell/localized-app-header";
import { LocalizedTabBar } from "@/components/shell/localized-tab-bar";
import { TabBar } from "@/components/shell/tab-bar";

/**
 * Shell for every signed-in page. No session read here: a layout-level read
 * would block every page (see docs/…/authentication-with-cache-components).
 * Shell text follows the profile locale (#72), so it streams in behind
 * <Suspense>; the instant fallbacks have no text, so nothing shows in the
 * wrong language. The layout stays mounted across navigations, so this only
 * happens on a full page load.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:pl-24">
      {/* The pathname and the locale are request data: show the shell
          instantly, then the localized header with the current section. */}
      <Suspense fallback={<AppHeader messages={null} pathname={null} />}>
        <LocalizedAppHeader />
      </Suspense>
      {/* Bottom padding keeps content clear of the fixed tab bar, the home
          indicator and the quick-add "+" (3.5rem + 1rem gap above the bar). */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col pr-[max(env(safe-area-inset-right),1rem)] pb-[calc(3.5rem+env(safe-area-inset-bottom)+5.5rem)] pl-[max(env(safe-area-inset-left),1rem)] md:pb-28">
        {children}
      </div>
      <Suspense fallback={<TabBar messages={null} pathname={null} />}>
        <LocalizedTabBar />
      </Suspense>
      {/* Its data loads when opened, so it never blocks a page. */}
      <Suspense fallback={<QuickAddFallback />}>
        <LocalizedQuickAdd />
      </Suspense>
    </div>
  );
}
