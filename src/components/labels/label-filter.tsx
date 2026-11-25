import Link from "next/link";

import type { Label } from "@/lib/db/labels";

const CHIP =
  "flex min-h-11 max-w-48 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 aria-[current=page]:border-foreground aria-[current=page]:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground";

/**
 * Activity's label filter: "All" plus one chip per label, scrolling sideways.
 * Each chip is a link (`/activity?label=<id>`), so the filter survives a reload.
 */
export function LabelFilter({
  labels,
  activeId,
  allLabel,
  ariaLabel,
}: {
  /** Sorted. */
  labels: Label[];
  /** null = no filter. */
  activeId: string | null;
  allLabel: string;
  ariaLabel: string;
}) {
  return (
    <nav aria-label={ariaLabel} className="-mx-4 overflow-x-auto px-4">
      <ul className="flex w-max gap-2">
        <li>
          <Link
            href="/activity"
            replace
            aria-current={activeId === null ? "page" : undefined}
            className={CHIP}
          >
            {allLabel}
          </Link>
        </li>
        {labels.map((label) => (
          <li key={label.id}>
            <Link
              href={`/activity?label=${label.id}`}
              replace
              aria-current={label.id === activeId ? "page" : undefined}
              className={CHIP}
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: label.color ?? "var(--muted-foreground)" }}
                aria-hidden
              />
              <span className="truncate">{label.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
