import { getMessages } from "@/lib/i18n";

/**
 * The app's es-CO strings. Tests find buttons by these, not by copied text,
 * so rewording a label doesn't break them.
 */
export const m = getMessages("es-CO");

/** The en strings, for the tests of a user whose profile locale is en (#72). */
export const mEn = getMessages("en");
