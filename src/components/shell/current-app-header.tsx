"use client";

import { usePathname } from "next/navigation";

import { AppHeader } from "@/components/shell/app-header";
import type { Messages } from "@/lib/i18n";

/** AppHeader for the current URL. Reads the pathname: render inside <Suspense>. */
export function CurrentAppHeader({ messages }: { messages: Messages["nav"] }) {
  return <AppHeader messages={messages} pathname={usePathname()} />;
}
