import { SUPPORTED_LOCALES } from "@/config/app";
import { getMessages, type Messages } from "@/lib/i18n";

export type DeleteAccountErrorKey = keyof Messages["settings"]["deleteAccount"]["errors"];

/**
 * The confirmation word of every locale ("ELIMINAR", "DELETE"), so the
 * server accepts the word the user was shown whatever their language.
 */
const CONFIRM_WORDS = SUPPORTED_LOCALES.map((locale) =>
  normalize(getMessages(locale).settings.deleteAccount.confirmWord),
);

function normalize(value: string): string {
  return value.trim().toLocaleUpperCase("es-CO");
}

/** Whether the typed text is a confirmation word: case and outer spaces ignored. */
export function isDeleteConfirmation(typed: unknown): boolean {
  return typeof typed === "string" && CONFIRM_WORDS.includes(normalize(typed));
}
