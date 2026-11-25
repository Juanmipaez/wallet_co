import Link from "next/link";

import type { LabelWithUsage } from "@/lib/db/labels";
import { format, type Messages } from "@/lib/i18n";

/** One label in Settings › Labels: color, name and how many transactions use it. Opens the edit form. */
export function LabelRow({ label, messages: m }: { label: LabelWithUsage; messages: Messages["labels"] }) {
  const uses =
    label.useCount === 0
      ? m.usesNone
      : label.useCount === 1
        ? m.usesOne
        : format(m.uses, { count: label.useCount });

  return (
    <li>
      <Link
        href={`/settings/labels/${label.id}/edit`}
        className="flex min-h-14 items-center gap-3 rounded-xl px-3 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span
          className="size-4 shrink-0 rounded-full"
          style={{ backgroundColor: label.color ?? "var(--muted-foreground)" }}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate font-medium">{label.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{uses}</span>
      </Link>
    </li>
  );
}
