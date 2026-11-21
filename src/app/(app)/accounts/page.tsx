import { Suspense } from "react";

import { AccountsOverview } from "@/components/accounts/accounts-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function AccountsPage() {
  const m = getMessages(DEFAULT_LOCALE).accounts;

  return (
    <Suspense fallback={<div className="my-6 h-28 rounded-xl border border-border" aria-hidden />}>
      <AccountsOverview messages={m} />
    </Suspense>
  );
}
