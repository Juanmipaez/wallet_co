"use client";

import { useState, useTransition } from "react";

import { saveAccountRate } from "@/app/(app)/accounts/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RATE_BASES,
  parseRateForm,
  type RateBasis,
  type RateErrorKey,
} from "@/lib/accounts/schemas";
import { D } from "@/lib/finance/decimal";
import { eaToMv, formatPercent } from "@/lib/finance/rates";
import { format, type Messages } from "@/lib/i18n";

/** "Add rate" button that opens a small inline form: rate, E.A./M.V., from date. */
export function RateForm({
  accountId,
  today,
  hasRate,
  locale,
  messages: r,
}: {
  accountId: string;
  today: string;
  hasRate: boolean;
  locale: string;
  messages: Messages["accountDetail"]["rates"];
}) {
  const [open, setOpen] = useState(false);
  const [rate, setRate] = useState("");
  const [basis, setBasis] = useState<RateBasis>("ea");
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [error, setError] = useState<RateErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full"
        onClick={() => setOpen(true)}
      >
        {hasRate ? r.add : r.addFirst}
      </Button>
    );
  }

  // Live preview in both bases, from what gets stored (E.A., 8 decimals).
  const parsed = parseRateForm({ rate, basis, effectiveFrom: today });
  const preview =
    rate.trim() !== "" && parsed.ok
      ? format(r.preview, {
          ea: formatPercent(new D(parsed.data.rateEa), locale),
          mv: formatPercent(eaToMv(new D(parsed.data.rateEa)), locale),
        })
      : null;

  function close() {
    setOpen(false);
    setRate("");
    setBasis("ea");
    setEffectiveFrom(today);
    setError(null);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await saveAccountRate(accountId, { rate, basis, effectiveFrom });
      if (result.ok) close();
      else setError(result.error);
    });
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="rate-value">{r.rate}</Label>
        <div className="flex gap-2">
          <Input
            id="rate-value"
            inputMode="decimal"
            autoComplete="off"
            placeholder="9,35"
            value={rate}
            onChange={(event) => setRate(event.target.value)}
            className="h-11 flex-1 text-base tabular-nums"
            aria-invalid={error === "invalidRate"}
            aria-describedby="rate-value-hint"
            autoFocus
          />
          <fieldset className="grid grid-cols-2 gap-1">
            <legend className="sr-only">{r.basisLabel}</legend>
            {RATE_BASES.map((option) => (
              <label
                key={option}
                className="flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-lg border border-input text-sm font-semibold transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name="rate-basis"
                  value={option}
                  checked={basis === option}
                  onChange={() => setBasis(option)}
                  className="sr-only"
                />
                {r.basis[option]}
              </label>
            ))}
          </fieldset>
        </div>
        <p id="rate-value-hint" className="text-xs text-muted-foreground">
          {preview ?? r.basisHint}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="rate-from">{r.effectiveFrom}</Label>
        <Input
          id="rate-from"
          type="date"
          value={effectiveFrom}
          onChange={(event) => setEffectiveFrom(event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidDate"}
          aria-describedby="rate-from-hint"
          required
        />
        <p id="rate-from-hint" className="text-xs text-muted-foreground">
          {r.effectiveFromHint}
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {r.errors[error]}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11" onClick={close}>
          {r.cancel}
        </Button>
        <Button type="submit" className="h-11" disabled={isPending || rate.trim() === ""}>
          {isPending ? r.saving : r.save}
        </Button>
      </div>
    </form>
  );
}
