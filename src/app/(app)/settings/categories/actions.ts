"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import {
  categoryErrorFromDb,
  parseCategoryForm,
  type CategoryErrorKey,
  type CategoryFormInput,
  type CategoryKind,
} from "@/lib/categories/schemas";
import { createClient } from "@/lib/db/server";

const listPath = (kind: CategoryKind) => `/settings/categories?kind=${kind}`;

export async function createCategory(
  input: CategoryFormInput,
): Promise<ActionResult<never, CategoryErrorKey>> {
  const parsed = parseCategoryForm(input);
  if (!parsed.ok) return parsed;
  const { name, kind, parentId, icon, color, isFixed } = parsed.data;

  const supabase = await createClient();
  // user_id comes from its default (auth.uid()); RLS and the shape trigger check the rest.
  const { error } = await supabase.from("categories").insert({
    name,
    kind,
    parent_id: parentId,
    icon,
    color,
    is_fixed: isFixed,
  });
  if (error) return { ok: false, error: categoryErrorFromDb(error.code) };

  redirect(listPath(kind));
}

export async function updateCategory(
  id: string,
  input: CategoryFormInput,
): Promise<ActionResult<never, CategoryErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const parsed = parseCategoryForm(input);
  if (!parsed.ok) return parsed;
  const { name, kind, parentId, icon, color, isFixed } = parsed.data;

  const supabase = await createClient();
  // System categories send their unchanged kind and no parent; the trigger
  // rejects any attempt to change those.
  const { data, error } = await supabase
    .from("categories")
    .update({ name, kind, parent_id: parentId, icon, color, is_fixed: isFixed })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: categoryErrorFromDb(error.code) };
  if (data.length === 0) return { ok: false, error: "notFound" };

  redirect(listPath(kind));
}

/**
 * Archiving hides a category (and its subcategories) from pickers; nothing is
 * deleted. Restoring a subcategory also restores its parent so it isn't orphaned.
 */
export async function setCategoryArchived(
  id: string,
  archived: boolean,
): Promise<ActionResult<never, CategoryErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };

  const supabase = await createClient();
  const { data: category, error: readError } = await supabase
    .from("categories")
    .select("kind, parent_id")
    .eq("id", id)
    .maybeSingle();
  if (readError) return { ok: false, error: "generic" };
  if (!category) return { ok: false, error: "notFound" };

  // id and parent_id are uuids from our own DB, safe inside the filter string.
  const scope =
    archived || category.parent_id === null
      ? `id.eq.${id},parent_id.eq.${id}`
      : `id.eq.${id},id.eq.${category.parent_id}`;
  const { error } = await supabase
    .from("categories")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .or(scope);
  if (error) return { ok: false, error: "generic" };

  redirect(listPath(category.kind));
}

/** Deletes a category for good; its subcategories go with it (FK cascade). */
export async function deleteCategory(
  id: string,
): Promise<ActionResult<never, CategoryErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };

  const supabase = await createClient();
  // RLS never matches system categories, so they come back as "not found".
  const { data, error } = await supabase
    .from("categories")
    .delete()
    .eq("id", id)
    .select("kind");
  if (error) return { ok: false, error: "generic" };
  const [deleted] = data;
  if (!deleted) return { ok: false, error: "notFound" };

  redirect(listPath(deleted.kind));
}
