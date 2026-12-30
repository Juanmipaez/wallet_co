import { CurrentAppHeader } from "@/components/shell/current-app-header";
import { DocumentLang } from "@/components/shell/document-lang";
import { getMessages } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/server";

/**
 * The header in the user's language, plus <html lang>. Reads the session:
 * render inside <Suspense>.
 */
export async function LocalizedAppHeader() {
  const locale = await getLocale();

  return (
    <>
      <DocumentLang locale={locale} />
      <CurrentAppHeader messages={getMessages(locale).nav} />
    </>
  );
}
