export type DayGroup<T> = { date: string; items: T[] };

/**
 * Groups transactions by their local date, newest day first; within a day the
 * most recently created comes first. Doesn't reorder the input.
 */
export function groupByDay<T extends { date: string; createdAt: string }>(
  items: readonly T[],
): DayGroup<T>[] {
  const sorted = [...items].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  const groups: DayGroup<T>[] = [];
  for (const item of sorted) {
    const last = groups.at(-1);
    if (last && last.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }
  return groups;
}

/** Calendar arithmetic on YYYY-MM-DD strings (no timezone involved). */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Header for a day: "Hoy", "Ayer", or e.g. "sáb, 21 nov" (with the year when
 * it isn't the current one). `today` is the user's local date, passed in.
 */
export function dayLabel(
  isoDate: string,
  today: string,
  locale: string,
  words: { today: string; yesterday: string },
): string {
  if (isoDate === today) return words.today;
  if (isoDate === addDays(today, -1)) return words.yesterday;
  const sameYear = isoDate.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}
