import { CurrentTabBar } from "@/components/shell/current-tab-bar";
import { getLocaleMessages } from "@/lib/i18n/server";

/** The tab bar in the user's language. Reads the session: render inside <Suspense>. */
export async function LocalizedTabBar() {
  return <CurrentTabBar messages={(await getLocaleMessages()).nav} />;
}
