import { DeleteLabelButton } from "@/components/labels/delete-label-button";
import { LabelForm } from "@/components/labels/label-form";
import { BackLink } from "@/components/shell/back-link";
import { listLabelsWithUsage } from "@/lib/db/labels";
import { getLocaleMessages } from "@/lib/i18n/server";
import { toLabelColor } from "@/lib/labels/schemas";

/** Edit form for one label, plus delete. Render inside <Suspense>. */
export async function EditLabelLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // The list is small, and it carries the use count the delete warning needs.
  const [labels, messages] = await Promise.all([listLabelsWithUsage(), getLocaleMessages()]);
  const label = labels.find((candidate) => candidate.id === id);
  const m = messages.labels;

  const header = (
    <div className="flex flex-col gap-1">
      <BackLink href="/settings/labels" label={m.backToLabels} />
      <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.editTitle}</h2>
    </div>
  );

  if (!label) {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <p className="py-16 text-center text-sm text-muted-foreground">{m.form.errors.notFound}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-6">
      {header}
      <LabelForm
        messages={m.form}
        labelId={label.id}
        defaults={{ name: label.name, color: toLabelColor(label.color) }}
      />
      <div className="border-t border-border pt-6">
        <DeleteLabelButton labelId={label.id} useCount={label.useCount} messages={m.form} />
      </div>
    </div>
  );
}
