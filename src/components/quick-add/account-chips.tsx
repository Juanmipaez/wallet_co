"use client";

/** The "To" accounts of a quick-add transfer, three per row (SPEC §8.1). */
export function AccountChips({
  accounts,
  selectedId,
  onSelect,
  label,
  emptyText,
}: {
  accounts: { id: string; name: string; color: string | null }[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Names the group for screen readers, e.g. "Hacia". */
  label: string;
  /** Shown when no other account shares the source account's currency. */
  emptyText: string;
}) {
  if (accounts.length === 0) {
    return (
      <p className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
        {emptyText}
      </p>
    );
  }

  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
      {accounts.map((account) => {
        const selected = account.id === selectedId;
        return (
          <button
            key={account.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(account.id)}
            className={`flex min-h-11 items-center gap-2 rounded-xl border px-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none ${
              selected ? "border-foreground bg-muted font-medium" : "border-border hover:bg-muted"
            }`}
          >
            <span
              className="size-3 shrink-0 rounded-full"
              style={{ backgroundColor: account.color ?? "var(--muted-foreground)" }}
              aria-hidden
            />
            <span className="min-w-0 truncate">{account.name}</span>
          </button>
        );
      })}
    </div>
  );
}
