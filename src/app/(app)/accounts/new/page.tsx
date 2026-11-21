import { Suspense } from "react";

import { NewAccountLoader } from "@/components/accounts/new-account-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function NewAccountPage() {
  const m = getMessages(DEFAULT_LOCALE).accounts;

  return (
    <div className="flex flex-col gap-6 py-6">
      <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.newTitle}</h2>
      <Suspense fallback={<div className="h-96" aria-hidden />}>
        <NewAccountLoader messages={m} />
      </Suspense>
    </div>
  );
}
