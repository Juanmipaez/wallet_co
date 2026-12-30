import { Suspense } from "react";

import { AccountDetail } from "@/components/accounts/account-detail";

export default function AccountPage({ params }: PageProps<"/accounts/[id]">) {
  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-48 rounded-xl border border-border" aria-hidden />}>
      <AccountDetail params={params} />
    </Suspense>
  );
}
