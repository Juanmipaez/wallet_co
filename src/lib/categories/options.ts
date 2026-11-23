import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  type CategoryColor,
  type CategoryIcon,
  type CategoryKind,
} from "@/lib/categories/schemas";

type OptionSource = {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId: string | null;
  isSystem: boolean;
  archived: boolean;
};

/**
 * Categories that `selfId` (or a new category, when null) can be placed inside:
 * active, top-level, not system, and not itself. Mirrors the DB shape trigger.
 */
export function parentCandidates(
  categories: readonly OptionSource[],
  selfId: string | null,
): { id: string; name: string; kind: CategoryKind }[] {
  return categories
    .filter(
      (category) =>
        category.parentId === null &&
        !category.isSystem &&
        !category.archived &&
        category.id !== selfId,
    )
    .map(({ id, name, kind }) => ({ id, name, kind }));
}

/** A stored icon if the form offers it; otherwise the generic tag. */
export function toCategoryIcon(value: string | null): CategoryIcon {
  return CATEGORY_ICONS.find((icon) => icon === value) ?? "tag";
}

/** A stored color if the form offers it; otherwise the first swatch. */
export function toCategoryColor(value: string | null): CategoryColor {
  return CATEGORY_COLORS.find((color) => color === value) ?? CATEGORY_COLORS[0];
}
