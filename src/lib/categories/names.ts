import { SUPPORTED_LOCALES } from "@/config/app";
import { getMessages, isLocale } from "@/lib/i18n";

type SystemNames = ReturnType<typeof getMessages>["categories"]["systemNames"];

function isSystemKey(key: string): key is keyof SystemNames {
  return Object.hasOwn(getMessages().categories.systemNames, key);
}

/**
 * The name to show for a category (#72). System categories are seeded in
 * es-CO; while one still has its default name, in any catalog, it shows in
 * the user's locale. A renamed one, and every user category, shows as stored.
 */
export function categoryDisplayName(
  name: string,
  systemKey: string | null,
  locale: string,
): string {
  if (systemKey === null || !isSystemKey(systemKey) || !isLocale(locale)) return name;
  const isDefault = SUPPORTED_LOCALES.some(
    (l) => getMessages(l).categories.systemNames[systemKey] === name,
  );
  return isDefault ? getMessages(locale).categories.systemNames[systemKey] : name;
}
