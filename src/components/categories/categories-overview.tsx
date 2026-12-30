import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { BackLink } from "@/components/shell/back-link";
import { CategoryRow } from "@/components/categories/category-row";
import { buttonVariants } from "@/components/ui/button";
import { CATEGORY_KINDS, isCategoryKind } from "@/lib/categories/schemas";
import { buildCategoryTree } from "@/lib/categories/tree";
import { listCategories } from "@/lib/db/categories";
import { getProfilePrefs } from "@/lib/db/profile";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * Expense/income toggle, the active categories as a tree, and the archived ones.
 * Reads the session and search params: render inside <Suspense>.
 */
export async function CategoriesOverview({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { kind: kindParam } = await searchParams;
  const kind = isCategoryKind(kindParam) ? kindParam : "expense";
  const [categories, prefs] = await Promise.all([listCategories(), getProfilePrefs()]);
  const m = (await getLocaleMessages()).categories;

  const ofKind = categories.filter((category) => category.kind === kind);
  const active = buildCategoryTree(
    ofKind.filter((category) => !category.archived),
    prefs.locale,
  );
  const archived = buildCategoryTree(
    ofKind.filter((category) => category.archived),
    prefs.locale,
  );

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href="/settings" label={m.backToSettings} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">{m.title}</h2>
      </div>

      <nav className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" aria-label={m.title}>
        {CATEGORY_KINDS.map((option) => (
          <Link
            key={option}
            href={`/settings/categories?kind=${option}`}
            replace
            aria-current={option === kind ? "page" : undefined}
            className="flex min-h-11 items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
          >
            {m.kinds[option]}
          </Link>
        ))}
      </nav>

      {active.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{m.empty}</p>
      ) : (
        <ul className="-mx-3 flex flex-col">
          {active.flatMap(({ category, children }) => [
            <CategoryRow key={category.id} category={category} messages={m} />,
            ...children.map((child) => (
              <CategoryRow key={child.id} category={child} isChild messages={m} />
            )),
          ])}
        </ul>
      )}

      <Link
        href={`/settings/categories/new?kind=${kind}`}
        className={buttonVariants({ className: "h-11 w-full gap-2" })}
      >
        <PlusIcon className="size-4" aria-hidden />
        {m.add}
      </Link>

      {archived.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">{m.archivedSection}</h3>
          <ul className="-mx-3 flex flex-col">
            {archived.flatMap(({ category, children }) => [
              <CategoryRow key={category.id} category={category} messages={m} />,
              ...children.map((child) => (
                <CategoryRow key={child.id} category={child} isChild messages={m} />
              )),
            ])}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
