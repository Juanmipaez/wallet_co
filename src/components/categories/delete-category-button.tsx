"use client";

import { useState, useTransition } from "react";

import { deleteCategory } from "@/app/(app)/settings/categories/actions";
import { Button } from "@/components/ui/button";
import { format, type Messages } from "@/lib/i18n";

/** Two-step delete: the first tap shows what will be lost, the second deletes. */
export function DeleteCategoryButton({
  categoryId,
  childCount,
  messages: f,
}: {
  categoryId: string;
  childCount: number;
  messages: Messages["categories"]["form"];
}) {
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="destructive"
        className="h-11 w-full"
        onClick={() => setConfirming(true)}
      >
        {f.delete}
      </Button>
    );
  }

  const warning =
    childCount === 0
      ? f.deleteWarning
      : childCount === 1
        ? f.deleteWarningOneChild
        : format(f.deleteWarningChildren, { count: childCount });

  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4"
      role="group"
      aria-label={f.delete}
    >
      <p role="alert" className="text-center text-sm">
        {failed ? f.errors.generic : warning}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={isPending}
          onClick={() => {
            setConfirming(false);
            setFailed(false);
          }}
        >
          {f.deleteCancel}
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="h-11"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = await deleteCategory(categoryId);
              if (!result.ok) setFailed(true);
            })
          }
        >
          {f.deleteConfirm}
        </Button>
      </div>
    </div>
  );
}
