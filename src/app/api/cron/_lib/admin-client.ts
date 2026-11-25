import { createClient } from "@supabase/supabase-js";

import { getSupabaseEnv } from "@/lib/db/env";
import type { Database } from "@/lib/db/types";

/**
 * Supabase client with the **secret key**: acts as service_role and bypasses
 * RLS. Only cron routes (src/app/api/cron/**) may use it (CLAUDE.md, SPEC §10,
 * ADR 0008); it lives in this private folder so nothing else imports it by
 * accident. Never use it with data from a request.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY. Locally: `supabase status` → SECRET_KEY into .env.local (see README).",
    );
  }
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
