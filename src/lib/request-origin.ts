/**
 * The origin the browser actually used (e.g. http://192.168.1.26:3000 from a
 * phone on the LAN). In route handlers `request.url` can report the server's
 * own hostname (localhost in dev), so redirects built from it break on other
 * devices. Vercel sets these headers itself in production.
 */
export function originFromHeaders(headers: Headers, fallback: string): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host) return new URL(fallback).origin;

  const proto =
    headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    new URL(fallback).protocol.replace(":", "");
  return `${proto}://${host.split(",")[0]?.trim()}`;
}
