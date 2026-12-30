import { LabelForm } from "@/components/labels/label-form";
import { BackLink } from "@/components/shell/back-link";
import { getLocaleMessages } from "@/lib/i18n/server";
import { DEFAULT_LABEL_COLOR } from "@/lib/labels/schemas";

/** New-label form in the user's language. Reads the session: render inside <Suspense>. */
export async function NewLabelLoader() {
  const m = (await getLocaleMessages()).labels;

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href="/settings/labels" label={m.backToLabels} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.newTitle}</h2>
      </div>
      <LabelForm messages={m.form} defaults={{ name: "", color: DEFAULT_LABEL_COLOR }} />
    </div>
  );
}
