"use client";

import { ChevronRightIcon } from "lucide-react";

import { CategoryIcon } from "@/components/categories/category-icon";
import type { Category } from "@/lib/db/categories";

/** Up to 8 category chips plus "Más", three per row (SPEC §8.1). */
export function CategoryChips({
  chips,
  selectedId,
  onSelect,
  onMore,
  moreLabel,
}: {
  chips: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMore: () => void;
  moreLabel: string;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {chips.map((category) => {
        const selected = category.id === selectedId;
        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(category.id)}
            className={`flex min-h-11 items-center gap-2 rounded-xl border px-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none ${
              selected
                ? "border-foreground bg-muted font-medium"
                : "border-border hover:bg-muted"
            }`}
          >
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: category.color ?? "var(--muted-foreground)" }}
            >
              <CategoryIcon icon={category.icon} className="size-3.5" />
            </span>
            <span className="min-w-0 truncate">{category.name}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onMore}
        className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-dashed border-border px-2 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {moreLabel}
        <ChevronRightIcon className="size-4" aria-hidden />
      </button>
    </div>
  );
}
