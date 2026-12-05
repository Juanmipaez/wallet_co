import { isMonth, type Month } from "@/lib/finance/budget";

/** The `?month=` a Budget sub-page came from, or `fallback` if it's missing or malformed. */
export function monthParam(value: unknown, fallback: Month): Month {
  return typeof value === "string" && isMonth(value) ? value : fallback;
}

/** Where a page reached with `?from=home` goes back to (#61). */
export const FROM_HOME = "home";

/**
 * Where "Mark received" goes back to (#61): Home when it was opened from
 * there (`?from=home`), else the Budget month it came from (or this month's
 * Budget when the month is missing or malformed). Nothing else is followed.
 */
export function receiveReturnPath(month: unknown, from: unknown): string {
  if (from === FROM_HOME) return "/";
  return typeof month === "string" && isMonth(month) ? `/budget?month=${month}` : "/budget";
}
