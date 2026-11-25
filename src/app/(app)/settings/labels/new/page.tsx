import { LabelForm } from "@/components/labels/label-form";
import { BackLink } from "@/components/shell/back-link";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";
import { DEFAULT_LABEL_COLOR } from "@/lib/labels/schemas";

export default function NewLabelPage() {
  const m = getMessages(DEFAULT_LOCALE).labels;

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
