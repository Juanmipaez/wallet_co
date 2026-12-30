import { cache } from "react";

import { createClient } from "@/lib/db/server";
import { parsePresets, type InstitutionPreset } from "@/lib/presets/schemas";

/**
 * Institution presets (#74), in display order. Global rows, readable by any
 * signed-in user; invalid ones are left out (see `parsePresets`). Read once
 * per request (React `cache`).
 *
 * Presets are optional, so a failed read gives none instead of breaking the
 * new-account form: e.g. a deploy running for a moment before its migration,
 * or a PR preview against the production database before the merge.
 */
export const listPresets = cache(async (): Promise<InstitutionPreset[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("institution_presets")
    .select("code, name, country, color, logo_url, defaults")
    .order("sort_order")
    .order("code");
  if (error) {
    console.error("listPresets: institution_presets not readable", error.message);
    return [];
  }
  return parsePresets(data);
});
