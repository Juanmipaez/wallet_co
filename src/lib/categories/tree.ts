/** The fields the tree needs; the DB `Category` type satisfies this. */
export type TreeCategory = {
  id: string;
  name: string;
  parentId: string | null;
  isSystem: boolean;
};

export type CategoryNode<T extends TreeCategory> = { category: T; children: T[] };

/**
 * Groups a flat list into parents with their children, both sorted by name
 * (locale-aware). System categories go last so "Otros…" closes the list.
 * A child whose parent isn't in the list (e.g. the parent is archived and the
 * list only has active rows) is shown as a top-level node instead of dropped.
 */
export function buildCategoryTree<T extends TreeCategory>(
  categories: readonly T[],
  locale: string,
): CategoryNode<T>[] {
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const byName = (a: T, b: T) =>
    Number(a.isSystem) - Number(b.isSystem) || collator.compare(a.name, b.name);

  const ids = new Set(categories.map((category) => category.id));
  const childrenOf = new Map<string, T[]>();
  const roots: T[] = [];
  for (const category of categories) {
    if (category.parentId !== null && ids.has(category.parentId)) {
      const siblings = childrenOf.get(category.parentId) ?? [];
      siblings.push(category);
      childrenOf.set(category.parentId, siblings);
    } else {
      roots.push(category);
    }
  }

  return roots.sort(byName).map((category) => ({
    category,
    children: (childrenOf.get(category.id) ?? []).sort(byName),
  }));
}
