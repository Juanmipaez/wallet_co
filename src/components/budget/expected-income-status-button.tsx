"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setExpectedIncomeCancelled } from "@/app/(app)/budget/actions";
import { Button } from "@/components/ui/button";
import type { ExpectedIncomeErrorKey } from "@/lib/budget/expected-income-schemas";
import type { Messages } from "@/lib/i18n";

/**
 * Cancels an expected item (on its edit page) or restores a cancelled one (in
 * the Budget list). Either can be undone with the other, so no confirm step.
 * `redirectTo` is where to go after cancelling; restoring stays on the page.
 */
export function ExpectedIncomeStatusButton({
  itemId,
  cancel,
  redirectTo,
  messages: m,
}: {
  itemId: string;
  /** true: "Cancel this income"; false: "Restore". */
  cancel: boolean;
  redirectTo?: string;
  messages: Messages["budget"]["expected"];
}) {
  const router = useRouter();
  const [error, setError] = useState<ExpectedIncomeErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant={cancel ? "outline" : "ghost"}
        className={cancel ? "h-11 w-full" : "h-11"}
        disabled={isPending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await setExpectedIncomeCancelled(itemId, cancel);
            if (!result.ok) setError(result.error);
            else if (redirectTo) router.push(redirectTo);
          });
        }}
      >
        {cancel ? (isPending ? m.cancelling : m.cancelItem) : isPending ? m.restoring : m.restore}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {m.errors[error]}
        </p>
      ) : null}
    </div>
  );
}
