import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const codeSchema = z.string().trim().regex(/^\d{6}$/);

/**
 * Where to go after signing in. Only same-site paths are allowed, so a crafted
 * `?next=https://evil.example` or `?next=//evil.example` can't redirect users away.
 */
export function safeRedirectPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  // "//host" and "/\host" are treated as other origins by browsers.
  if (next.startsWith("//") || next.startsWith("/\\")) return "/";
  // Never send a signed-in user back to the login or auth handlers.
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/auth/")) {
    return "/";
  }
  return next;
}
