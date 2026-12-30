import { BackLink } from "@/components/shell/back-link";
import { CategoryForm } from "@/components/categories/category-form";
import { parentCandidates, toCategoryColor, toCategoryIcon } from "@/lib/categories/options";
import { isCategoryKind } from "@/lib/categories/schemas";
import { listCategories } from "@/lib/db/categories";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * New-category form. `?kind=` preselects expense/income; `?parent=<id>` starts a
 * subcategory with the parent's kind, icon and color.
 * Reads the session and search params: render inside <Suspense>.
 */
export async function NewCategoryLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { kind: kindParam, parent: parentParam } = await searchParams;
  const categories = await listCategories();
  const m = (await getLocaleMessages()).categories;
  const parentOptions = parentCandidates(categories, null);
  const parent = categories.find(
    (category) =>
      category.id === parentParam && parentOptions.some((option) => option.id === category.id),
  );
  const kind = parent?.kind ?? (isCategoryKind(kindParam) ? kindParam : "expense");

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href={`/settings/categories?kind=${kind}`} label={m.backToCategories} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">
          {parent ? format(m.form.newSubTitle, { parent: parent.name }) : m.form.newTitle}
        </h2>
      </div>
      <CategoryForm
        messages={m}
        parentOptions={parentOptions}
        canChangeKind
        defaults={{
          name: "",
          kind,
          parentId: parent?.id ?? "",
          icon: parent ? toCategoryIcon(parent.icon) : "tag",
          color: toCategoryColor(parent?.color ?? null),
          isFixed: parent?.isFixed ?? false,
        }}
      />
    </div>
  );
}
