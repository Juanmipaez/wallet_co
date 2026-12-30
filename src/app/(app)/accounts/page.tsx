import { Suspense } from "react";

import { AccountsOverview } from "@/components/accounts/accounts-overview";

export default function AccountsPage() {
  return (
    <Suspense fallback={<div className="my-6 h-28 rounded-xl border border-border" aria-hidden />}>
      <AccountsOverview />
    </Suspense>
  );
}
