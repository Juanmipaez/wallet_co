import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

import { getSupabaseEnv } from "@/lib/db/env";
import type { Database } from "@/lib/db/types";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Acts as the signed-in user (publishable key + session cookies), so RLS applies.
 * Create one per request; never share it between requests.
 */
export async function createClient() {
  // Supabase compares token expiry with the current time, so everything after
  // this point must run per request, never while prerendering.
  await connection();
  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can't set cookies. Safe to ignore once the
          // proxy refreshes the session on every request (issue #5).
        }
      },
    },
  });
}
