import { SettingsIcon } from "lucide-react";
import Link from "next/link";

import type { Messages } from "@/lib/i18n";
import { navKeyForPath, SETTINGS_HREF } from "@/lib/nav";

/**
 * Sticky header with the current section's title and the Settings button.
 * `pathname` is null in the instant fallback, before the current URL is known;
 * `messages` is null there too, before the user's language is known (#72):
 * no text then, and the Settings button is inert until the real one streams in.
 */
export function AppHeader({
  messages: m,
  pathname,
}: {
  messages: Messages["nav"] | null;
  pathname: string | null;
}) {
  const key = pathname === null ? null : navKeyForPath(pathname);
  const title = key === null || m === null ? "" : m[key];
  const onSettings = key === "settings";

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between pr-[max(env(safe-area-inset-right),0.5rem)] pl-[max(env(safe-area-inset-left),1rem)]">
        <h1 className="font-heading text-lg font-semibold tracking-tight">{title}</h1>
        <Link
          href={SETTINGS_HREF}
          aria-label={m?.settings}
          aria-hidden={m === null || undefined}
          tabIndex={m === null ? -1 : undefined}
          aria-current={onSettings ? "page" : undefined}
          className={`flex size-11 items-center justify-center rounded-lg transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 ${
            onSettings ? "text-foreground" : "text-muted-foreground"
          }`}
        >
          <SettingsIcon className="size-5" aria-hidden />
        </Link>
      </div>
    </header>
  );
}
