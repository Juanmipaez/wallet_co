import type { Label } from "@/lib/db/labels";

/** A label as a small pill: color dot + name. For display only (not a button). */
export function LabelChip({ label }: { label: Pick<Label, "name" | "color"> }) {
  return (
    <span className="inline-flex max-w-40 shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: label.color ?? "var(--muted-foreground)" }}
        aria-hidden
      />
      <span className="truncate">{label.name}</span>
    </span>
  );
}
