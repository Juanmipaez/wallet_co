import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { APP_NAME, type Locale } from "@/config/app";
import { formatParts, type Messages } from "@/lib/i18n";
import { legalPath } from "@/lib/legal/paths";

const LINK = "font-medium text-primary underline underline-offset-4";

/**
 * A sentence of the legal text, with {app}, {privacy} and {terms} filled in.
 * The last two become links to the other page.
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
