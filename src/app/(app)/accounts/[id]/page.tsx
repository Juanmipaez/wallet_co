import { Suspense } from "react";

import { AccountDetail } from "@/components/accounts/account-detail";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function AccountPage({ params }: PageProps<"/accounts/[id]">) {
  const m = getMessages(DEFAULT_LOCALE);

  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-48 rounded-xl border border-border" aria-hidden />}>
      <AccountDetail params={params} messages={m} />
    </Suspense>
  );
}
