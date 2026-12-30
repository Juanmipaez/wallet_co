import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/legal-document";
import { APP_NAME } from "@/config/app";
import { getMessages } from "@/lib/i18n";

// Public: the proxy lets signed-out visitors read it (src/lib/auth/routes.ts).
export const metadata: Metadata = {
  title: `${getMessages("en").legal.privacy.title} · ${APP_NAME}`,
};

export default function PrivacyEnPage() {
  return <LegalDocument doc="privacy" locale="en" />;
}
