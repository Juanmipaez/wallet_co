import { Suspense } from "react";

import { EditAccountLoader } from "@/components/accounts/edit-account-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function EditAccountPage({ params }: PageProps<"/accounts/[id]/edit">) {
  const m = getMessages(DEFAULT_LOCALE).accounts;

  return (
    <div className="flex flex-col gap-6 py-6">
      <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.editTitle}</h2>
      {/* params are request data: read them inside the boundary. */}
      <Suspense fallback={<div className="h-96" aria-hidden />}>
        <EditAccountLoader params={params} messages={m} />
      </Suspense>
    </div>
  );
}
