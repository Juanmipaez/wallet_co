import { NextResponse, type NextRequest } from "next/server";

import { loginErrorFromCode } from "@/lib/auth/errors";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { safeRedirectPath } from "@/lib/auth/schemas";
import { createClient } from "@/lib/db/server";
import { originFromHeaders } from "@/lib/request-origin";

/** Google sends the user back here with a one-time code to swap for a session. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = originFromHeaders(request.headers, request.url);
  const code = searchParams.get("code");
  const next = safeRedirectPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));

    const loginUrl = new URL(LOGIN_PATH, origin);
    loginUrl.searchParams.set("error", loginErrorFromCode(error.code));
    return NextResponse.redirect(loginUrl);
  }

  // No code: the user cancelled at Google, or the provider sent an error.
  const loginUrl = new URL(LOGIN_PATH, origin);
  loginUrl.searchParams.set("error", "googleUnavailable");
  return NextResponse.redirect(loginUrl);
}
