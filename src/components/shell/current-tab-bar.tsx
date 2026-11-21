"use client";

import { usePathname } from "next/navigation";

import { TabBar } from "@/components/shell/tab-bar";
import type { Messages } from "@/lib/i18n";

/** TabBar for the current URL. Reads the pathname: render inside <Suspense>. */
export function CurrentTabBar({ messages }: { messages: Messages["nav"] }) {
  return <TabBar messages={messages} pathname={usePathname()} />;
}
