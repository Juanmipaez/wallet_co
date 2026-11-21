"use client";

import { useState, useTransition } from "react";

import { setAccountArchived } from "@/app/(app)/accounts/actions";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

export function ArchiveAccountButton({
  accountId,
  archived,
  messages: f,
}: {
  accountId: string;
  archived: boolean;
  messages: Messages["accounts"]["form"];
}) {
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant={archived ? "outline" : "destructive"}
        className="h-11 w-full"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await setAccountArchived(accountId, !archived);
            if (!result.ok) setFailed(true);
          })
        }
      >
        {archived ? f.unarchive : f.archive}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {failed ? f.errors.generic : f.archiveHint}
      </p>
    </div>
  );
}
