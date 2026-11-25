"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/db/server";
import {
  labelErrorFromDb,
  parseLabelForm,
  type LabelErrorKey,
  type LabelFormInput,
} from "@/lib/labels/schemas";

const LIST_PATH = "/settings/labels";

export async function createLabel(
  input: LabelFormInput,
): Promise<ActionResult<never, LabelErrorKey>> {
  const parsed = parseLabelForm(input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  // user_id comes from its default (auth.uid()); RLS checks the rest.
  const { error } = await supabase.from("labels").insert(parsed.data);
  if (error) return { ok: false, error: labelErrorFromDb(error.code) };

  redirect(LIST_PATH);
}

export async function updateLabel(
  id: string,
  input: LabelFormInput,
): Promise<ActionResult<never, LabelErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };
  const parsed = parseLabelForm(input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("labels")
    .update(parsed.data)
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: labelErrorFromDb(error.code) };
  if (data.length === 0) return { ok: false, error: "notFound" };

  redirect(LIST_PATH);
}

/** Deletes a label for good; it's removed from its transactions, which stay (FK cascade). */
export async function deleteLabel(id: string): Promise<ActionResult<never, LabelErrorKey>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "notFound" };

  const supabase = await createClient();
  const { data, error } = await supabase.from("labels").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "generic" };
  if (data.length === 0) return { ok: false, error: "notFound" };

  redirect(LIST_PATH);
}
