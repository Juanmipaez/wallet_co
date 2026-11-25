"use client";

import { useState, useTransition } from "react";

import { deleteTransaction, deleteTransfer } from "@/app/(app)/activity/actions";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

/**
 * Two-step delete: the first tap explains, the second deletes. For a transfer
 * (`transferGroupId`) it deletes both legs.
 */
export function DeleteTransactionButton({
  transactionId,
  transferGroupId,
  returnTo,
  messages: m,
}: {
  transactionId: string;
  transferGroupId?: string;
  returnTo: string;
  messages: Messages["transactions"]["form"];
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
        {transferGroupId ? m.deleteTransfer : m.delete}
      </Button>
    );
  }

  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4"
      role="group"
      aria-label={transferGroupId ? m.deleteTransfer : m.delete}
    >
      <p role="alert" className="text-center text-sm">
        {failed ? m.errors.generic : transferGroupId ? m.deleteTransferWarning : m.deleteWarning}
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
          {m.deleteCancel}
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="h-11"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = transferGroupId
                ? await deleteTransfer(transferGroupId, returnTo)
                : await deleteTransaction(transactionId, returnTo);
              if (!result.ok) setFailed(true);
            })
          }
        >
          {m.deleteConfirm}
        </Button>
      </div>
    </div>
  );
}
