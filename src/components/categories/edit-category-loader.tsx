import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { ArchiveCategoryButton } from "@/components/categories/archive-category-button";
import { BackLink } from "@/components/shell/back-link";
import { CategoryForm } from "@/components/categories/category-form";
import { DeleteCategoryButton } from "@/components/categories/delete-category-button";
import { buttonVariants } from "@/components/ui/button";
import { parentCandidates, toCategoryColor, toCategoryIcon } from "@/lib/categories/options";
import { listCategories } from "@/lib/db/categories";
import { getLocaleMessages } from "@/lib/i18n/server";

/** System categories that invite the user to create their own (option (a) in #18). */
const OTHER_KEYS = new Set(["other_expense", "other_income"]);

/**
 * Edit form for one category, plus add-subcategory, archive and delete.
 * "Otros gastos"/"Otros ingresos" lead with a "create your own" call to action.
 * Render inside <Suspense>.
 */
export async function EditCategoryLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // One query: the category, its children and the parent options all come from the list.
  const categories = await listCategories();
  const m = (await getLocaleMessages()).categories;
  const category = categories.find((candidate) => candidate.id === id);

  if (!category) {
    return (
      <div className="flex flex-col gap-6 py-6">
        <BackLink href="/settings/categories" label={m.backToCategories} />
        <p className="py-16 text-center text-sm text-muted-foreground">{m.form.errors.notFound}</p>
      </div>
    );
  }

  const childCount = categories.filter((candidate) => candidate.parentId === id).length;
  const hasChildren = childCount > 0;
  const canBeChild = !category.isSystem && !hasChildren;
  const canHaveChildren =
    !category.isSystem && category.parentId === null && !category.archived;
  const isOther = category.systemKey !== null && OTHER_KEYS.has(category.systemKey);

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href={`/settings/categories?kind=${category.kind}`} label={m.backToCategories} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">{m.form.editTitle}</h2>
      </div>

      {isOther ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-muted/50 p-4">
          <p className="text-sm">{m.form.otherHint}</p>
          <Link
            href={`/settings/categories/new?kind=${category.kind}`}
            className={buttonVariants({ className: "h-11 w-full gap-2" })}
          >
            <PlusIcon className="size-4" aria-hidden />
            {m.form.createOwn}
          </Link>
        </section>
      ) : null}

      <CategoryForm
        messages={m}
        categoryId={category.id}
        parentOptions={canBeChild ? parentCandidates(categories, category.id) : []}
        canChangeKind={!category.isSystem && !hasChildren}
        defaults={{
          name: category.name,
          kind: category.kind,
          parentId: category.parentId ?? "",
          icon: toCategoryIcon(category.icon),
          color: toCategoryColor(category.color),
          isFixed: category.isFixed,
        }}
      />

      {canHaveChildren ? (
        <Link
          href={`/settings/categories/new?parent=${category.id}`}
          className={buttonVariants({ variant: "outline", className: "h-11 w-full gap-2" })}
        >
          <PlusIcon className="size-4" aria-hidden />
          {m.form.addSub}
        </Link>
      ) : null}

      {category.isSystem ? (
        <p className="text-center text-xs text-muted-foreground">{m.form.systemHint}</p>
      ) : (
        <div className="flex flex-col gap-4 border-t border-border pt-6">
          <ArchiveCategoryButton
            categoryId={category.id}
            archived={category.archived}
            hasChildren={hasChildren}
            messages={m.form}
          />
          <DeleteCategoryButton categoryId={category.id} childCount={childCount} messages={m.form} />
        </div>
      )}
    </div>
  );
}
