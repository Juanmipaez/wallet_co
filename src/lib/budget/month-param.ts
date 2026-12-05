import { isMonth, type Month } from "@/lib/finance/budget";

/** The `?month=` a Budget sub-page came from, or `fallback` if it's missing or malformed. */
export function monthParam(value: unknown, fallback: Month): Month {
  return typeof value === "string" && isMonth(value) ? value : fallback;
}
