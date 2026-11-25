import type { CategoryKind } from "@/lib/categories/schemas";

/** The fields chip ranking needs; the DB `Category` type satisfies this. */
export type ChipSource = {
  id: string;
  name: string;
  kind: CategoryKind;
  isSystem: boolean;
  archived: boolean;
};

/** How many category chips quick-add shows before "Más" (SPEC §8.1). */
export const CHIP_LIMIT = 8;

/**
 * Category chips for quick-add: active categories of `kind`, most used in the
 * last 90 days first (`usage`: category id → count). Ties, and categories never
 * used, go alphabetically with system ones ("Otros…", "Ajustes") last.
 */
export function rankCategoryChips<T extends ChipSource>(
  categories: readonly T[],
  usage: ReadonlyMap<string, number>,
  kind: CategoryKind,
  locale: string,
  limit = CHIP_LIMIT,
): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return categories
    .filter((category) => category.kind === kind && !category.archived)
    .sort(
      (a, b) =>
        (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) ||
        Number(a.isSystem) - Number(b.isSystem) ||
        collator.compare(a.name, b.name),
    )
    .slice(0, limit);
}

/**
 * The account quick-add pre-selects (SPEC §8.1): the one last used with the
 * chosen category, else the last one used at all, else the first active one.
 * Archived or deleted accounts are skipped.
 */
export function pickAccount({
  categoryId,
  lastByCategory,
  lastOverall,
  active,
}: {
  categoryId: string | null;
  lastByCategory: ReadonlyMap<string, string>;
  lastOverall: string | null;
  /** Active account ids, in display order. */
  active: readonly string[];
}): string | null {
  const candidates = [
    categoryId === null ? undefined : lastByCategory.get(categoryId),
    lastOverall ?? undefined,
  ];
  return candidates.find((id) => id !== undefined && active.includes(id)) ?? active[0] ?? null;
}

/**
 * The accounts a transfer can go to: the other active accounts in the source
 * account's currency, in display order (cross-currency transfers come in #23).
 */
export function transferTargets<T extends { id: string; currency: string }>(
  accounts: readonly T[],
  fromId: string | null,
): T[] {
  const from = accounts.find((account) => account.id === fromId);
  if (!from) return [];
  return accounts.filter((account) => account.id !== from.id && account.currency === from.currency);
}
