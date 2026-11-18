import { redirect } from "next/navigation";

import { LOGIN_PATH } from "@/lib/auth/routes";
import { createClient } from "@/lib/db/server";

export type CurrentUser = {
  id: string;
  email: string | null;
};

/**
 * The single server-side place that reads the session (the proxy is the first
 * check, this is the second). Reads cookies, so call it inside a <Suspense>
 * boundary, never at the top of a layout.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect(LOGIN_PATH);

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
  };
}
