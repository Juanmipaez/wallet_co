import Link from "next/link";

import { LegalText } from "@/components/legal/legal-text";
import { BackLink } from "@/components/shell/back-link";
import { APP_NAME, type Locale } from "@/config/app";
import { format, getMessages } from "@/lib/i18n";
import { legalPath, type LegalDoc } from "@/lib/legal/paths";

/** The privacy policy or the terms, in Spanish (binding) or English (#77). */
export function LegalDocument({ doc, locale }: { doc: LegalDoc; locale: Locale }) {
  const m = getMessages(locale).legal;
  const content = m[doc];
  const otherLocale: Locale = locale === "en" ? "es-CO" : "en";
  const otherDoc: LegalDoc = doc === "privacy" ? "terms" : "privacy";
  const text = (value: string) => <LegalText text={value} messages={m} locale={locale} />;

  return (
    <main
      lang={locale}
      className="mx-auto flex w-full max-w-prose flex-1 flex-col px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),2rem)]"
    >
      <nav className="flex items-center justify-between gap-2">
        {/* "/" sends signed-out visitors to the login page and everyone else home. */}
        <BackLink href="/" label={format(m.back, { app: APP_NAME })} />
        <Link
          href={legalPath(doc, otherLocale)}
          hrefLang={otherLocale}
          lang={otherLocale}
          className="flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {m.switchLanguage}
        </Link>
      </nav>

      <article className="mt-4 flex flex-col gap-6 text-sm leading-relaxed">
        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{content.title}</h1>
          <p className="text-xs text-muted-foreground">{m.effective}</p>
          <p>{text(content.intro)}</p>
        </header>

        {content.sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-2">
            <h2 className="font-heading text-base font-semibold">
              {format(section.title, { app: APP_NAME })}
            </h2>
            {section.body.map((block, i) =>
              typeof block === "string" ? (
                <p key={i}>{text(block)}</p>
              ) : (
                <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5">
                  {block.map((item) => (
                    <li key={item}>{text(item)}</li>
                  ))}
                </ul>
              ),
            )}
          </section>
        ))}

        <footer className="flex flex-col gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
          <p>{m.translationNote}</p>
          <p>{text(`{${otherDoc}}`)}</p>
        </footer>
      </article>
    </main>
  );
}
