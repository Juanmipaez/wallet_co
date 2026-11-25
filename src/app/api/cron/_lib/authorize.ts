import { createHash, timingSafeEqual } from "node:crypto";

/** Shorter secrets are treated as missing: `openssl rand -hex 32` makes a good one. */
export const MIN_CRON_SECRET_LENGTH = 32;

/**
 * True when the request carries `Authorization: Bearer <CRON_SECRET>`, which
 * Vercel Cron sends on its own when the env var is set. Fails closed when the
 * secret is missing or too short. Compares fixed-length hashes in constant
 * time, so the response time doesn't leak how much of the token matched.
 */
export function isAuthorizedCron(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH || !authorization) return false;
  const given = createHash("sha256").update(authorization).digest();
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(given, expected);
}
