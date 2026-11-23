"use client";

import { useState, useTransition } from "react";

import { setCategoryArchived } from "@/app/(app)/settings/categories/actions";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

export function ArchiveCategoryButton({
  categoryId,
  archived,
  hasChildren,
  messages: f,
}: {
  categoryId: string;
  archived: boolean;
  hasChildren: boolean;
  messages: Messages["categories"]["form"];
}) {
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await setCategoryArchived(categoryId, !archived);
            if (!result.ok) setFailed(true);
          })
        }
      >
        {archived ? f.unarchive : f.archive}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {failed ? f.errors.generic : hasChildren ? f.archiveHintChildren : f.archiveHint}
      </p>
    </div>
  );
}
