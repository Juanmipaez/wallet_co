export type MathRow = {
  /** Defaults to the label; set it when labels can repeat. */
  key?: string;
  label: string;
  value: string;
  /** Smaller lines under the label: the formula or a detail. */
  hint?: string | readonly string[];
  /** The result row: drawn bolder, with a rule above it. */
  result?: boolean;
};

/** One step of "show the math" per row: label (and formula) on the left, number on the right (#42). */
export function MathRows({ rows }: { rows: readonly MathRow[] }) {
  return (
    <dl className="flex flex-col divide-y divide-border">
      {rows.map((row) => (
        <div
          key={row.key ?? row.label}
          className={`flex min-h-11 items-center justify-between gap-3 py-2 ${row.result ? "border-t-2 border-border" : ""}`}
        >
          <dt className="flex min-w-0 flex-col">
            <span className={`text-sm ${row.result ? "font-medium" : "text-muted-foreground"}`}>{row.label}</span>
            {[row.hint ?? []].flat().map((line) => (
              <span key={line} className="text-xs text-muted-foreground tabular-nums">
                {line}
              </span>
            ))}
          </dt>
          <dd className={`shrink-0 text-right text-sm tabular-nums ${row.result ? "font-semibold" : "font-medium"}`}>
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
