/** Sorts by name the way people read them: ignoring case and accents. Returns a new array. */
export function sortByName<T extends { name: string }>(items: readonly T[], locale: string): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: "base" }));
}
