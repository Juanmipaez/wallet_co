"use client";

import { useId, useState, useTransition } from "react";

import { deleteAccount } from "@/app/(app)/settings/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isDeleteConfirmation, type DeleteAccountErrorKey } from "@/lib/auth/delete-account";
import { format, type Messages } from "@/lib/i18n";

/**
 * Two-step account deletion (#78): the first tap explains what is lost, then
 * the user types the confirmation word before the delete button turns on.
 */
export function DeleteAccountSection({
  messages: m,
}: {
  messages: Messages["settings"]["deleteAccount"];
}) {
  const inputId = useId();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<DeleteAccountErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <section className="flex flex-col gap-2 rounded-xl border border-border p-4">
        <p className="text-sm text-muted-foreground">{m.hint}</p>
        <Button
          type="button"
          variant="destructive"
          className="h-11 w-full"
          onClick={() => setConfirming(true)}
        >
          {m.title}
        </Button>
      </section>
    );
  }

  const word = m.confirmWord;
  const canDelete = isDeleteConfirmation(typed) && !isPending;

  return (
    <section
      className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4"
      aria-label={m.title}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">{m.warningTitle}</h2>
        <p className="text-sm text-muted-foreground">{m.warning}</p>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canDelete) return;
          setError(null);
          startTransition(async () => {
            // On success the action redirects, so a result only comes back on error.
            const result = await deleteAccount({ confirmation: typed });
            if (!result.ok) setError(result.error);
          });
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor={inputId}>{format(m.confirmLabel, { word })}</Label>
          <Input
            id={inputId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="h-11"
            disabled={isPending}
            aria-invalid={error === "mismatch" || undefined}
          />
        </div>
        {error ? (
          <p role="alert" className="text-center text-sm text-destructive">
            {format(m.errors[error], { word })}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={isPending}
            onClick={() => {
              setConfirming(false);
              setTyped("");
              setError(null);
            }}
          >
            {m.cancel}
          </Button>
          <Button type="submit" variant="destructive" className="h-11" disabled={!canDelete}>
            {isPending ? m.deleting : m.confirm}
          </Button>
        </div>
      </form>
    </section>
  );
}
