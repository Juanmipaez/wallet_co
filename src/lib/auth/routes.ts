export const LOGIN_PATH = "/login";

/** Paths anyone can open. Everything else requires a session. */
function isPublicPath(pathname: string): boolean {
  return (
    pathname === LOGIN_PATH ||
    pathname.startsWith("/auth/") // OAuth callback and email-link confirm handlers
  );
}

export type RouteAccess =
  | { action: "allow" }
  | { action: "redirect"; to: string };

/**
 * Decides what the proxy does with a request. Signed-out users go to /login
 * (remembering where they were going); signed-in users skip /login.
 */
export function resolveRouteAccess(
  pathname: string,
  search: string,
  isSignedIn: boolean,
): RouteAccess {
  if (isSignedIn) {
    return pathname === LOGIN_PATH
      ? { action: "redirect", to: "/" }
      : { action: "allow" };
  }
  if (isPublicPath(pathname)) return { action: "allow" };

  const next = `${pathname}${search}`;
  return {
    action: "redirect",
    to: next === "/" ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(next)}`,
  };
}
