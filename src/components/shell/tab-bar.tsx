import {
  ArrowLeftRightIcon,
  HouseIcon,
  PiggyBankIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import type { Messages } from "@/lib/i18n";
import { isActiveTab, TABS, type Tab } from "@/lib/nav";

const ICONS: Record<Tab["key"], LucideIcon> = {
  home: HouseIcon,
  accounts: WalletIcon,
  budget: PiggyBankIcon,
  activity: ArrowLeftRightIcon,
};

/**
 * Bottom tab bar on phones (above the iPhone home indicator); a left side
 * rail from md (768 px) up. `pathname` is null in the instant fallback, before
 * the current URL is known (then no tab is highlighted). `messages` is null
 * there too, before the user's language is known (#72): labels are blank
 * placeholders of the same height, so nothing shows in the wrong language.
 */
export function TabBar({
  messages: m,
  pathname,
}: {
  messages: Messages["nav"] | null;
  pathname: string | null;
}) {
  return (
    <nav
      aria-label={m?.label}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:inset-x-auto md:top-0 md:left-0 md:w-24 md:border-t-0 md:border-r md:pt-[max(env(safe-area-inset-top),1rem)] md:pb-0 md:pl-[env(safe-area-inset-left)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4 md:flex md:max-w-none md:flex-col md:gap-2">
        {TABS.map((tab) => {
          const Icon = ICONS[tab.key];
          const active = pathname !== null && isActiveTab(pathname, tab.href);
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors outline-none focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 md:min-h-16 md:rounded-lg ${
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                {m ? m[tab.key] : <span className="invisible" aria-hidden>{"\u00a0"}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
