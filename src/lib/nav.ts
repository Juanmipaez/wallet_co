import type { Messages } from "@/lib/i18n";

export type NavKey = keyof Omit<Messages["nav"], "label">;

export type Tab = { key: Exclude<NavKey, "settings">; href: string };

/** Bottom tab bar on mobile, side rail on desktop (SPEC §8.2). */
export const TABS: readonly Tab[] = [
  { key: "home", href: "/" },
  { key: "accounts", href: "/accounts" },
  { key: "budget", href: "/budget" },
  { key: "activity", href: "/activity" },
];

export const SETTINGS_HREF = "/settings";

/** `/` matches only itself; other tabs also match their sub-pages (`/accounts/123`). */
export function isActiveTab(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Title for the header: the active tab's name, or Settings. Falls back to Home. */
export function navKeyForPath(pathname: string): NavKey {
  if (isActiveTab(pathname, SETTINGS_HREF)) return "settings";
  return TABS.find((tab) => isActiveTab(pathname, tab.href))?.key ?? "home";
}
