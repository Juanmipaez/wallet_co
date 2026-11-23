import { ChevronRightIcon, TagsIcon } from "lucide-react";
import Link from "next/link";

import type { Messages } from "@/lib/i18n";

/** Settings row that opens Settings → Categories. */
export function CategoriesLink({ messages: m }: { messages: Messages["settings"] }) {
  return (
    <Link
      href="/settings/categories"
      className="flex min-h-16 items-center gap-3 rounded-xl border border-border px-4 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <TagsIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{m.categories}</span>
        <span className="truncate text-xs text-muted-foreground">{m.categoriesHint}</span>
      </span>
      <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
