import { NextResponse, type NextRequest } from "next/server";

import { LOGIN_PATH } from "@/lib/auth/routes";
import { safeRedirectPath } from "@/lib/auth/schemas";
import { createClient } from "@/lib/db/server";

/**
 * Fallback link in the sign-in email (supabase/templates/sign-in.html).
 * Works on any device because it carries a token hash, not a PKCE verifier.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = safeRedirectPath(searchParams.get("next"));

  if (tokenHash && type === "email") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "email",
    });
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  }

  const loginUrl = new URL(LOGIN_PATH, request.url);
  loginUrl.searchParams.set("error", "linkInvalid");
  return NextResponse.redirect(loginUrl);
}
