export const LOGIN_PATH = "/login";
export const WELCOME_PATH = "/welcome";
/**
 * The optional step after the welcome screen (#74): first accounts from bank
 * presets. The user is already onboarded there, so leaving it never traps them.
 */
export const WELCOME_ACCOUNTS_PATH = "/welcome/accounts";
export const PRIVACY_PATH = "/privacy";
export const TERMS_PATH = "/terms";

/** Where account deletion (#78) lands: the login page, with a confirmation. */
export const ACCOUNT_DELETED_PARAM = "deleted";
export const ACCOUNT_DELETED_PATH = `${LOGIN_PATH}?${ACCOUNT_DELETED_PARAM}=1`;

/**
 * Legal pages (#77): readable by anyone, signed in or not, so people can
 * read them before signing up.
 */
function isPublicPage(pathname: string): boolean {
  return [PRIVACY_PATH, TERMS_PATH].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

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
  | { isSignedIn: true; isOnboarded: boolean };

export type RouteAccess =
  | { action: "allow" }
  | { action: "redirect"; to: string };

/**
 * Decides what the proxy does with a request:
 * - auth handlers, cron routes and the legal pages → always allowed
 * - signed out → /login (remembering where they were going)
 * - signed in, not onboarded → /welcome
 * - signed in and onboarded → skip /login and /welcome
 */
export function resolveRouteAccess(
  pathname: string,
  search: string,
  session: SessionState,
): RouteAccess {
  if (isAuthHandler(pathname) || isCronRoute(pathname) || isPublicPage(pathname)) {
    return { action: "allow" };
  }

  if (!session.isSignedIn) {
    if (pathname === LOGIN_PATH) return { action: "allow" };
    const next = `${pathname}${search}`;
    return {
      action: "redirect",
      to: next === "/" ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(next)}`,
    };
  }

  if (!session.isOnboarded) {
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
