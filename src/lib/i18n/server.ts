import { cache } from "react";

import type { Locale } from "@/config/app";
import { getProfilePrefs } from "@/lib/db/profile";
import { getMessages, type Messages } from "@/lib/i18n";

/**
 * The signed-in user's locale (`profiles.locale`, #72). Reads the session:
 * call it inside a <Suspense> boundary, never at the top of a page or layout.
 * Read once per request; most loaders already read the profile anyway.
 */
export const getLocale = cache(async (): Promise<Locale> => (await getProfilePrefs()).locale);

/** The catalog for the signed-in user's locale. Same rules as getLocale. */
export const getLocaleMessages = cache(async (): Promise<Messages> => getMessages(await getLocale()));
