import { z } from "zod";

import { CATEGORY_COLORS } from "@/lib/categories/schemas";
import type { Messages } from "@/lib/i18n";

/** Same as the database check on labels.name. */
export const LABEL_NAME_MAX_LENGTH = 30;

/** Same as set_transaction_labels. */
export const MAX_LABELS_PER_TRANSACTION = 10;

/** Labels use the category swatches. */
export const LABEL_COLORS = CATEGORY_COLORS;
export type LabelColor = (typeof LABEL_COLORS)[number];

/** For a label created inline, which has no color yet. */
export const DEFAULT_LABEL_COLOR: LabelColor = "#64748b";

export type LabelErrorKey = keyof Messages["labels"]["form"]["errors"];

/** Label names are unique per user ignoring case (SPEC §5.2): this is the key. */
export function labelKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * The labels typed or picked for one transaction: trimmed, without blanks or
 * repeats ignoring case (the first spelling wins). The database matches them
 * to existing labels and creates the rest.
 */
export function normalizeLabelNames(
  names: readonly string[],
): { ok: true; names: string[] } | { ok: false; error: "labelTooLong" | "tooManyLabels" } {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (name === "" || seen.has(labelKey(name))) continue;
    if (name.length > LABEL_NAME_MAX_LENGTH) return { ok: false, error: "labelTooLong" };
    seen.add(labelKey(name));
    result.push(name);
  }
  if (result.length > MAX_LABELS_PER_TRANSACTION) return { ok: false, error: "tooManyLabels" };
  return { ok: true, names: result };
}

const labelFormSchema = z.object({
  name: z.string().trim().min(1).max(LABEL_NAME_MAX_LENGTH),
  color: z.enum(LABEL_COLORS),
});

export type LabelFormInput = z.input<typeof labelFormSchema>;
export type LabelFormData = z.output<typeof labelFormSchema>;

/** Validates the Settings › Labels form. */
export function parseLabelForm(
  input: unknown,
): { ok: true; data: LabelFormData } | { ok: false; error: LabelErrorKey } {
  const parsed = labelFormSchema.safeParse(input);
  if (!parsed.success) {
    const nameFailed = parsed.error.issues.some((issue) => issue.path[0] === "name");
    return { ok: false, error: nameFailed ? "invalidName" : "generic" };
  }
  return { ok: true, data: parsed.data };
}

/** Maps a Postgres error code from a label write to a form error. */
export function labelErrorFromDb(code: string | undefined): LabelErrorKey {
  if (code === "23505") return "duplicateName"; // unique (user_id, lower(name))
  return "generic";
}

/** A label's color for the form: its own if it's a swatch, otherwise the default. */
export function toLabelColor(value: string | null): LabelColor {
  return (LABEL_COLORS as readonly (string | null)[]).includes(value)
    ? (value as LabelColor)
    : DEFAULT_LABEL_COLOR;
}
