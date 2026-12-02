"use client";

import { Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";

import { deleteAccountRate } from "@/app/(app)/accounts/actions";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

/** Two-step delete of one rate: the trash button asks, "Borrar" deletes. */
export function DeleteRateButton({
  accountId,
  rateId,
  label,
  messages: r,
}: {
  accountId: string;
  rateId: string;
  /** "Borrar la tasa del 1 de nov": names which rate, for screen readers. */
  label: string;
  messages: Messages["accountDetail"]["rates"];
}) {
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 shrink-0"
        aria-label={label}
        onClick={() => setConfirming(true)}
      >
        <Trash2Icon className="size-4" aria-hidden />
      </Button>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label={label}>
      {failed ? (
        <span role="alert" className="text-xs text-destructive">
          {r.errors.generic}
        </span>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        className="h-11"
        disabled={isPending}
        onClick={() => {
          setConfirming(false);
          setFailed(false);
        }}
      >
        {r.deleteCancel}
      </Button>
      <Button
        type="button"
        variant="destructive"
        className="h-11"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await deleteAccountRate(accountId, rateId);
            if (!result.ok) setFailed(true);
          })
        }
      >
        {r.deleteConfirm}
      </Button>
    </div>
  );
}
