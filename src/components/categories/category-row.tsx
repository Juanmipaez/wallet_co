import Link from "next/link";

import { CategoryIcon } from "@/components/categories/category-icon";
import type { Category } from "@/lib/db/categories";
import type { Messages } from "@/lib/i18n";

const BADGE = "shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground";

/** One category in the list; subcategories are indented under their parent. Opens the edit form. */
export function CategoryRow({
  category,
  isChild = false,
  messages: m,
}: {
  category: Category;
  isChild?: boolean;
  messages: Messages["categories"];
}) {
  return (
    <li>
      <Link
        href={`/settings/categories/${category.id}/edit`}
        className={`flex min-h-14 items-center gap-3 rounded-xl px-3 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 ${
          isChild ? "pl-12" : ""
        } ${category.archived ? "opacity-60" : ""}`}
      >
        <span
          className={`flex shrink-0 items-center justify-center rounded-full text-white ${
            isChild ? "size-8" : "size-10"
          }`}
          style={{ backgroundColor: category.color ?? "var(--muted-foreground)" }}
        >
          <CategoryIcon icon={category.icon} className={isChild ? "size-4" : "size-5"} />
        </span>
        <span className={`min-w-0 flex-1 truncate ${isChild ? "text-sm" : "font-medium"}`}>
          {category.name}
        </span>
        {category.isFixed ? <span className={BADGE}>{m.fixed}</span> : null}
        {category.isSystem ? <span className={BADGE}>{m.system}</span> : null}
      </Link>
    </li>
  );
}

