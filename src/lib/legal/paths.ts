import type { Locale } from "@/config/app";
import { PRIVACY_PATH, TERMS_PATH } from "@/lib/auth/routes";

export type LegalDoc = "privacy" | "terms";

/** /privacy and /terms are in Spanish (the binding text); /privacy/en and /terms/en in English. */
export function legalPath(doc: LegalDoc, locale: Locale): string {
  const base = doc === "privacy" ? PRIVACY_PATH : TERMS_PATH;
  return locale === "en" ? `${base}/en` : base;
}
