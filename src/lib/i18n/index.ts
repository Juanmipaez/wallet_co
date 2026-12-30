import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from "@/config/app";
import { en } from "@/lib/i18n/messages/en";
import { esCO } from "@/lib/i18n/messages/es-CO";

/** Same shape as the es-CO catalog, with any string allowed as a value. */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof esCO>;

const catalogs: Record<Locale, Messages> = { "es-CO": esCO, en };

export function isLocale(value: unknown): value is Locale {
  return (SUPPORTED_LOCALES as readonly unknown[]).includes(value);
}

/** Messages for a locale; unknown values (e.g. a bad profile row) fall back to es-CO. */
export function getMessages(locale: unknown = DEFAULT_LOCALE): Messages {
  return catalogs[isLocale(locale) ? locale : DEFAULT_LOCALE];
}

/** Replaces `{name}` placeholders. Unknown placeholders are left as they are. */
export function format(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/**
 * Like `format`, but values can be anything (e.g. React links): returns the
 * template split into text and values, so a translated sentence can contain
 * a link. Unknown placeholders stay as text.
 */
export function formatParts<T>(
  template: string,
  values: Record<string, T>,
): (string | T)[] {
  return template
    .split(/(\{\w+\})/)
    .filter((part) => part !== "")
    .map((part) => {
      const key = /^\{(\w+)\}$/.exec(part)?.[1];
      return key !== undefined && Object.hasOwn(values, key) ? (values[key] as T) : part;
    });
}
