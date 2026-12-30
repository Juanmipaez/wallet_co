import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { APP_NAME, LEGAL_CONTACT_EMAIL, type Locale } from "@/config/app";
import { formatParts, type Messages } from "@/lib/i18n";
import { legalPath } from "@/lib/legal/paths";

const LINK = "font-medium text-primary underline underline-offset-4";

/**
 * A sentence of the legal text, with {app}, {email}, {privacy} and {terms}
 * filled in. The last three become links.
 */
export function LegalText({
  text,
  messages: m,
  locale,
}: {
  text: string;
  messages: Messages["legal"];
  locale: Locale;
}) {
  const values: Record<string, ReactNode> = {
    app: APP_NAME,
    email: (
      <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className={`${LINK} wrap-anywhere`}>
        {LEGAL_CONTACT_EMAIL}
      </a>
    ),
    privacy: (
      <Link href={legalPath("privacy", locale)} className={LINK}>
        {m.privacyLink}
      </Link>
    ),
    terms: (
      <Link href={legalPath("terms", locale)} className={LINK}>
        {m.termsLink}
      </Link>
    ),
  };

  return formatParts(text, values).map((part, i) => <Fragment key={i}>{part}</Fragment>);
}
