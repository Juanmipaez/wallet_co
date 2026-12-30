import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import {
  isInviteRequiredFromClaims,
  isOnboardedFromClaims,
  resolveRouteAccess,
} from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/db/env";
import type { Database } from "@/lib/db/types";

/**
 * Runs on every page request (src/proxy.ts): refreshes the Supabase session
 * cookie and redirects based on whether the user is signed in.
 */
export async function updateSession(request: NextRequest) {
  const { url, publishableKey } = getSupabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // Write refreshed cookies to the request (for this render) and the
        // response (for the browser).
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Don't put code between createServerClient and getClaims: getClaims is
  // what refreshes an expired session.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const access = resolveRouteAccess(
    request.nextUrl.pathname,
    request.nextUrl.search,
    claims
      ? {
          isSignedIn: true,
          isOnboarded: isOnboardedFromClaims(claims),
          isInviteRequired: isInviteRequiredFromClaims(claims),
        }
      : { isSignedIn: false },
  );
  if (access.action === "allow") return response;

  // Redirect, keeping any refreshed session cookies.
  const redirect = NextResponse.redirect(new URL(access.to, request.url));
  for (const cookie of response.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}
