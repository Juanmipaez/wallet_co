import { Suspense } from "react";

import { AppHeader } from "@/components/shell/app-header";
import { CurrentAppHeader } from "@/components/shell/current-app-header";
import { CurrentTabBar } from "@/components/shell/current-tab-bar";
import { TabBar } from "@/components/shell/tab-bar";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

/**
 * Shell for every signed-in page. No session read here: a layout-level read
 * would block every page (see docs/…/authentication-with-cache-components).
 * Shell text uses the default locale until the profile locale is wired in.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  const m = getMessages(DEFAULT_LOCALE).nav;

  return (
    <div className="flex min-h-full flex-1 flex-col md:pl-24">
      {/* The pathname is request data on dynamic routes (/accounts/[id]):
          show the shell instantly, then highlight the current section. */}
      <Suspense fallback={<AppHeader messages={m} pathname={null} />}>
        <CurrentAppHeader messages={m} />
      </Suspense>
      {/* Bottom padding keeps content clear of the fixed tab bar + home indicator. */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col pr-[max(env(safe-area-inset-right),1rem)] pb-[calc(3.5rem+env(safe-area-inset-bottom)+1.5rem)] pl-[max(env(safe-area-inset-left),1rem)] md:pb-8">
        {children}
      </div>
      <Suspense fallback={<TabBar messages={m} pathname={null} />}>
        <CurrentTabBar messages={m} />
      </Suspense>
    </div>
  );
}
