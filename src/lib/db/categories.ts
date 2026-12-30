import { categoryDisplayName } from "@/lib/categories/names";
import type { CategoryKind } from "@/lib/categories/schemas";
import { createClient } from "@/lib/db/server";
import { getLocale } from "@/lib/i18n/server";

export type Category = {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId: string | null;
  icon: string | null;
  color: string | null;
  isFixed: boolean;
  isSystem: boolean;
  /** How engines find system rows (SPEC §5.2); null for the user's own categories. */
  systemKey: string | null;
  archived: boolean;
};

const COLUMNS = "id, name, kind, parent_id, icon, color, is_fixed, is_system, system_key, archived_at";

type CategoryRow = {
  id: string;
  name: string;
  kind: CategoryKind;
  parent_id: string | null;
  icon: string | null;
  color: string | null;
  is_fixed: boolean;
  is_system: boolean;
  system_key: string | null;
  archived_at: string | null;
};

function toCategory(row: CategoryRow, locale: string): Category {
  return {
    id: row.id,
    name: categoryDisplayName(row.name, row.system_key, locale),
    kind: row.kind,
    parentId: row.parent_id,
    icon: row.icon,
    color: row.color,
    isFixed: row.is_fixed,
    isSystem: row.is_system,
    systemKey: row.system_key,
    archived: row.archived_at !== null,
  };
}

/**
 * All of the signed-in user's categories (RLS), unsorted: use buildCategoryTree.
 * System categories still named as seeded show in the user's locale (#72).
 */
export async function listCategories(): Promise<Category[]> {
  const supabase = await createClient();
  const [{ data, error }, locale] = await Promise.all([
    supabase.from("categories").select(COLUMNS),
    getLocale(),
  ]);
  if (error) throw error;
  return data.map((row) => toCategory(row, locale));
}

