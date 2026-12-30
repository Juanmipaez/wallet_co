import { QuickAdd } from "@/components/quick-add/quick-add";
import { getLocaleMessages } from "@/lib/i18n/server";

/** Quick-add in the user's language. Reads the session: render inside <Suspense>. */
export async function LocalizedQuickAdd() {
  const messages = await getLocaleMessages();

  return (
    <QuickAdd
      messages={{
        quickAdd: messages.quickAdd,
        errors: messages.transactions.form.errors,
        labels: messages.labels.picker,
      }}
    />
  );
}
