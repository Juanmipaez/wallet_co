"use client";

import { useState, useTransition } from "react";

import { setAssignment } from "@/app/(app)/budget/actions";
import { CategoryIcon } from "@/components/categories/category-icon";
import { Input } from "@/components/ui/input";
import { parseAssignedAmount, type AssignmentErrorKey } from "@/lib/budget/schemas";
import { formatAmountInput, formatMoney, minor, toMinor } from "@/lib/finance/money";
import { format, type Messages } from "@/lib/i18n";

/**
 * One expense category with the money assigned to it this month (#52) and
 * what's been spent from it (#53). The field holds the category's own amount
 * and saves when it loses focus or on Enter; a parent also shows its total
 * with its subcategories, and its spending includes theirs. The page
 * re-renders after saving, and the row is keyed by the saved amount, so its
 * state starts over from the stored value.
 */
export function AssignmentRow({
  month,
  categoryId,
  name,
  icon,
  color,
  isChild,
  archived,
  own,
  total,
  spent,
  left,
  percent,
  relying,
  currency,
  locale,
  messages: m,
}: {
  month: string;
  categoryId: string;
  name: string;
  icon: string | null;
  color: string | null;
  isChild: boolean;
  archived: boolean;
  /** Minor units as exact integer strings (a bigint can't be passed to a client component). */
  own: string;
  total: string;
  spent: string;
  left: string;
  /** Share of the assigned money spent, 0–100 (for the bar). */
  percent: number;
  /** Its assignment counts on expected income (#54). */
  relying: boolean;
  currency: string;
  locale: string;
  messages: Messages["budget"];
}) {
  const saved = toMinor(own);
  const totalMinor = toMinor(total);
  const spentMinor = toMinor(spent);
  const leftMinor = toMinor(left);
  const money = (value: bigint) => formatMoney(minor(value), currency, locale);
  const overspent = leftMinor < 0n;
  const [text, setText] = useState(saved === 0n ? "" : formatAmountInput(saved, currency));
  const [error, setError] = useState<AssignmentErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputId = `assign-${categoryId}`;

  function save() {
    const value = parseAssignedAmount(text, currency);
    if (value === null) {
      setError("invalidAmount");
      return;
    }
    setError(null);
    if (value === saved) return;
    startTransition(async () => {
      const result = await setAssignment({ month, categoryId, amount: text });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <li className={`flex flex-col gap-1 py-2 ${isChild ? "pl-9" : ""} ${archived ? "opacity-60" : ""}`}>
      <div className="flex min-h-11 items-center gap-3">
        <span
          className={`flex shrink-0 items-center justify-center rounded-full text-white ${
            isChild ? "size-8" : "size-10"
          }`}
          style={{ backgroundColor: color ?? "var(--muted-foreground)" }}
        >
          <CategoryIcon icon={icon} className={isChild ? "size-4" : "size-5"} />
        </span>
        <label htmlFor={inputId} className={`min-w-0 flex-1 truncate ${isChild ? "text-sm" : "font-medium"}`}>
          {name}
        </label>
        <Input
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          aria-label={format(m.assignLabel, { category: name })}
          aria-invalid={error !== null}
          aria-busy={isPending}
          className="h-11 w-32 text-right text-base tabular-nums"
        />
      </div>
      {totalMinor !== saved ? (
        <p className="text-right text-xs text-muted-foreground">
          {format(m.withChildren, { amount: money(totalMinor) })}
        </p>
      ) : null}
      {relying ? (
        <p
          data-testid={`relying-${categoryId}`}
          className="text-right text-xs text-amber-700 dark:text-amber-400"
        >
          {m.relying}
        </p>
      ) : null}
      {totalMinor > 0n || spentMinor !== 0n ? (
        <div className={`flex flex-col gap-1 ${isChild ? "pl-11" : "pl-13"}`}>
          {/* The text below says the same: the bar is decoration. */}
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className={`h-full rounded-full ${overspent ? "bg-destructive" : "bg-primary"}`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <p
            data-testid={`progress-${categoryId}`}
            className={`text-xs tabular-nums ${overspent ? "text-destructive" : "text-muted-foreground"}`}
          >
            {format(overspent ? m.overspent : m.spentLeft, {
              spent: money(spentMinor),
              left: money(overspent ? -leftMinor : leftMinor),
            })}
          </p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-right text-xs text-destructive">
          {m.errors[error]}
        </p>
      ) : isPending ? (
        <p className="text-right text-xs text-muted-foreground" aria-live="polite">
          {m.saving}
        </p>
      ) : null}
    </li>
  );
}
