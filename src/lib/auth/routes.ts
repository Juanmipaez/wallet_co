export const LOGIN_PATH = "/login";
export const WELCOME_PATH = "/welcome";

/** Auth handlers (OAuth callback, email-link confirm): always reachable. */
function isAuthHandler(pathname: string): boolean {
  return pathname.startsWith("/auth/");
}

/**
 * Cron routes (Vercel Cron, no session): always reachable. Each one checks
 * the CRON_SECRET bearer token itself.
 */
function isCronRoute(pathname: string): boolean {
  return pathname.startsWith("/api/cron/");
}

export type SessionState =
  | { isSignedIn: false }
  | { isSignedIn: true; isOnboarded: boolean; isInviteRequired: boolean };

export type RouteAccess =
  | { action: "allow" }
  | { action: "redirect"; to: string };

/**
 * Decides what the proxy does with a request:
 * - signed out → /login (remembering where they were going)
 * - signed in, not onboarded or still needing an invite code → /welcome
 * - signed in, onboarded and invited → skip /login and /welcome
 */
export function resolveRouteAccess(
  pathname: string,
  search: string,
  session: SessionState,
): RouteAccess {
  if (isAuthHandler(pathname) || isCronRoute(pathname)) return { action: "allow" };

  if (!session.isSignedIn) {
    if (pathname === LOGIN_PATH) return { action: "allow" };
    const next = `${pathname}${search}`;
    return {
      action: "redirect",
      to: next === "/" ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(next)}`,
    };
  }

  // Both flags: `onboarded` is user-writable, so it alone can't gate (ADR 0012).
  if (!session.isOnboarded || session.isInviteRequired) {
    return pathname === WELCOME_PATH
      ? { action: "allow" }
      : { action: "redirect", to: WELCOME_PATH };
  }

  if (pathname === LOGIN_PATH || pathname === WELCOME_PATH) {
    return { action: "redirect", to: "/" };
  }
  return { action: "allow" };
}

/** Reads the onboarding flag from the session's JWT claims (set by the welcome step). */
export function isOnboardedFromClaims(claims: { user_metadata?: unknown }): boolean {
  const metadata = claims.user_metadata;
  return (
    typeof metadata === "object" &&
    metadata !== null &&
    (metadata as Record<string, unknown>).onboarded === true
  );
}

/**
 * Reads the invite flag from the session's JWT claims. Set on every account
 * created after #76 and cleared by redeem_invite_code (ADR 0012); users can't
 * write app_metadata.
 */
export function isInviteRequiredFromClaims(claims: { app_metadata?: unknown }): boolean {
  const metadata = claims.app_metadata;
  return (
    typeof metadata === "object" &&
    metadata !== null &&
    (metadata as Record<string, unknown>).invite_required === true
  );
}
