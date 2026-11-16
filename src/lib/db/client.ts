import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "@/lib/db/env";
import type { Database } from "@/lib/db/types";

/**
 * Supabase client for Client Components ("use client").
 * Acts as the signed-in user via the session cookies, so RLS applies.
 */
export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient<Database>(url, publishableKey);
}
