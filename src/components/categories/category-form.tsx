"use client";

import { CheckIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { createCategory, updateCategory } from "@/app/(app)/settings/categories/actions";
import { CategoryIcon } from "@/components/categories/category-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  CATEGORY_KINDS,
  CATEGORY_NAME_MAX_LENGTH,
  type CategoryColor,
  type CategoryErrorKey,
  type CategoryIcon as CategoryIconName,
  type CategoryKind,
} from "@/lib/categories/schemas";
import type { Messages } from "@/lib/i18n";

export type CategoryFormDefaults = {
  name: string;
  kind: CategoryKind;
  /** "" = top-level. */
  parentId: string;
  icon: CategoryIconName;
  color: CategoryColor;
  isFixed: boolean;
};

/** A top-level, non-system category this one can be placed inside. */
export type ParentOption = { id: string; name: string; kind: CategoryKind };

const CHOICE =
  "flex cursor-pointer items-center justify-center rounded-lg border border-input transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50";

export function CategoryForm({
  messages: m,
  categoryId,
  defaults,
  parentOptions,
  canChangeKind,
}: {
  messages: Messages["categories"];
  /** Set when editing; omitted when creating. */
  categoryId?: string;
  defaults: CategoryFormDefaults;
  /** Empty when the category can't be a subcategory (system, or has children). */
  parentOptions: ParentOption[];
  /** False for system categories and categories with subcategories. */
  canChangeKind: boolean;
}) {
  const f = m.form;
  const [values, setValues] = useState(defaults);
  const [error, setError] = useState<CategoryErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const set = <K extends keyof CategoryFormDefaults>(key: K, value: CategoryFormDefaults[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  // A subcategory has its parent's kind, so only offer parents of the chosen kind.
  const parents = parentOptions.filter((option) => option.kind === values.kind);

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects to the list; a result only comes back on error.
      const result = categoryId
        ? await updateCategory(categoryId, values)
        : await createCategory(values);
      if (!result.ok) setError(result.error);
    });
  }

  const errorText = error ? f.errors[error] : null;

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="category-name">{f.name}</Label>
        <Input
          id="category-name"
          placeholder={f.namePlaceholder}
          maxLength={CATEGORY_NAME_MAX_LENGTH}
          value={values.name}
          onChange={(event) => set("name", event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidName" || error === "duplicateName"}
          autoFocus={!categoryId}
          required
        />
      </div>

      {canChangeKind && values.parentId === "" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{f.kind}</legend>
          <div className="grid grid-cols-2 gap-2">
            {CATEGORY_KINDS.map((kind) => (
              <label key={kind} className={`${CHOICE} min-h-11 text-sm font-medium`}>
                <input
                  type="radio"
                  name="kind"
                  value={kind}
                  checked={values.kind === kind}
                  onChange={() =>
                    setValues((current) => ({ ...current, kind, parentId: "", isFixed: false }))
                  }
                  className="sr-only"
                />
                {kind === "expense" ? f.kindExpense : f.kindIncome}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {parents.length > 0 ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="category-parent">{f.parent}</Label>
          <select
            id="category-parent"
            value={values.parentId}
            onChange={(event) => set("parentId", event.target.value)}
            className="h-11 rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            aria-invalid={error === "invalidParent"}
          >
            <option value="">{f.parentNone}</option>
            {parents.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{f.icon}</legend>
        <div className="grid grid-cols-6 gap-2">
          {CATEGORY_ICONS.map((icon) => (
            <label key={icon} className={`${CHOICE} aspect-square min-h-11`}>
              <input
                type="radio"
                name="icon"
                value={icon}
                checked={values.icon === icon}
                onChange={() => set("icon", icon)}
                className="sr-only"
                aria-label={icon}
              />
              <CategoryIcon icon={icon} className="size-5" />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{f.color}</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_COLORS.map((color) => (
            <label
              key={color}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full text-white has-focus-visible:ring-2 has-focus-visible:ring-ring/50 has-focus-visible:ring-offset-2"
              style={{ backgroundColor: color }}
            >
              <input
                type="radio"
                name="color"
                value={color}
                checked={values.color === color}
                onChange={() => set("color", color)}
                className="sr-only"
                aria-label={color}
              />
              {values.color === color ? <CheckIcon className="size-5" aria-hidden /> : null}
            </label>
          ))}
        </div>
      </fieldset>

      {values.kind === "expense" ? (
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={values.isFixed}
            onChange={(event) => set("isFixed", event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-foreground"
            aria-describedby="category-fixed-hint"
          />
          <span className="flex flex-col gap-1">
            <span className="text-sm font-medium">{f.fixed}</span>
            <span id="category-fixed-hint" className="text-xs text-muted-foreground">
              {f.fixedHint}
            </span>
          </span>
        </label>
      ) : null}

      {errorText ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {errorText}
        </p>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full"
        disabled={isPending || values.name.trim() === ""}
      >
        {isPending ? f.saving : f.save}
      </Button>
    </form>
  );
}
