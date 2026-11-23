import { z } from "zod";

import type { Messages } from "@/lib/i18n";

export const CATEGORY_KINDS = ["expense", "income"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/** Lucide icon names offered in the form; the seed uses a subset of these. */
export const CATEGORY_ICONS = [
  "shopping-cart",
  "utensils",
  "coffee",
  "car",
  "fuel",
  "bus",
  "car-taxi-front",
  "plane",
  "house",
  "key-round",
  "lightbulb",
  "wifi",
  "smartphone",
  "heart-pulse",
  "pill",
  "dumbbell",
  "film",
  "music",
  "beer",
  "repeat",
  "shopping-bag",
  "shirt",
  "sparkles",
  "graduation-cap",
  "baby",
  "paw-print",
  "gift",
  "wrench",
  "briefcase",
  "laptop",
  "banknote",
  "hand-coins",
  "piggy-bank",
  "trending-up",
  "percent",
  "scale",
  "tag",
  "ellipsis",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

/** Swatches offered in the form; includes every color the seed uses. */
export const CATEGORY_COLORS = [
  "#16a34a", // green
  "#0d9488", // teal
  "#0891b2", // cyan
  "#2563eb", // blue
  "#4f46e5", // indigo
  "#9333ea", // purple
  "#db2777", // pink
  "#e11d48", // rose
  "#dc2626", // red
  "#ea580c", // orange
  "#ca8a04", // yellow
  "#64748b", // slate
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const CATEGORY_NAME_MAX_LENGTH = 40;

export type CategoryErrorKey = keyof Messages["categories"]["form"]["errors"];

const categoryFormSchema = z.object({
  name: z.string().trim().min(1).max(CATEGORY_NAME_MAX_LENGTH),
  kind: z.enum(CATEGORY_KINDS),
  /** "" = top-level. */
  parentId: z.union([z.literal(""), z.uuid()]),
  icon: z.enum(CATEGORY_ICONS),
  color: z.enum(CATEGORY_COLORS),
  isFixed: z.boolean(),
});

export type CategoryFormInput = z.input<typeof categoryFormSchema>;

export type CategoryFormData = {
  name: string;
  kind: CategoryKind;
  parentId: string | null;
  icon: CategoryIcon;
  color: CategoryColor;
  isFixed: boolean;
};

/**
 * Validates the category form. "Fixed" only means something for expenses
 * (safe-to-spend, SPEC §9), so income categories are never fixed.
 * Shape rules that need other rows (two levels, same kind as the parent) are
 * enforced by the database trigger.
 */
export function parseCategoryForm(
  input: unknown,
): { ok: true; data: CategoryFormData } | { ok: false; error: CategoryErrorKey } {
  const parsed = categoryFormSchema.safeParse(input);
  if (!parsed.success) {
    const nameFailed = parsed.error.issues.some((issue) => issue.path[0] === "name");
    return { ok: false, error: nameFailed ? "invalidName" : "generic" };
  }
  const { name, kind, parentId, icon, color, isFixed } = parsed.data;
  return {
    ok: true,
    data: {
      name,
      kind,
      parentId: parentId === "" ? null : parentId,
      icon,
      color,
      isFixed: kind === "expense" && isFixed,
    },
  };
}

/** Maps a Postgres error code from a category write to a form error. */
export function categoryErrorFromDb(code: string | undefined): CategoryErrorKey {
  if (code === "23505") return "duplicateName"; // sibling name unique index
  if (code === "23514") return "invalidParent"; // categories_guard trigger
  return "generic";
}

export function isCategoryKind(value: unknown): value is CategoryKind {
  return (CATEGORY_KINDS as readonly unknown[]).includes(value);
}
