"use client";

import { XIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { dismissLeakAlert } from "@/app/(app)/accounts/actions";
import { Button } from "@/components/ui/button";

/** Dismisses one purchase's interest-leak alert (#75); the page reloads without it. */
export function DismissLeakButton({
  accountId,
  transactionId,
  label,
  errorText,
}: {
  accountId: string;
  transactionId: string;
  /** "Descartar el aviso de Mercado": names the purchase, for screen readers. */
  label: string;
  errorText: string;
}) {
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex shrink-0 items-center gap-1">
      {failed ? (
        <span role="alert" className="text-xs text-destructive">
          {errorText}
        </span>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="-mt-2 -mr-2 size-11"
        aria-label={label}
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            setFailed(false);
            const result = await dismissLeakAlert(accountId, transactionId);
            if (!result.ok) setFailed(true);
          })
        }
      >
        <XIcon className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
