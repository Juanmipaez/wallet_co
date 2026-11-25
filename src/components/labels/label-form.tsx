"use client";

import { CheckIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { createLabel, updateLabel } from "@/app/(app)/settings/labels/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
import {
  LABEL_COLORS,
  LABEL_NAME_MAX_LENGTH,
  type LabelColor,
  type LabelErrorKey,
} from "@/lib/labels/schemas";

export type LabelFormDefaults = { name: string; color: LabelColor };

/** Name and color of a label (Settings › Labels). */
export function LabelForm({
  messages: f,
  labelId,
  defaults,
}: {
  messages: Messages["labels"]["form"];
  /** Set when editing; omitted when creating. */
  labelId?: string;
  defaults: LabelFormDefaults;
}) {
  const [values, setValues] = useState(defaults);
  const [error, setError] = useState<LabelErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects to the list; a result only comes back on error.
      const result = labelId ? await updateLabel(labelId, values) : await createLabel(values);
      if (!result.ok) setError(result.error);
    });
  }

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
        <Label htmlFor="label-name">{f.name}</Label>
        <Input
          id="label-name"
          placeholder={f.namePlaceholder}
          maxLength={LABEL_NAME_MAX_LENGTH}
          value={values.name}
          onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
          className="h-11 text-base"
          aria-invalid={error === "invalidName" || error === "duplicateName"}
          autoFocus={!labelId}
          required
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{f.color}</legend>
        <div className="flex flex-wrap gap-2">
          {LABEL_COLORS.map((color) => (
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
                onChange={() => setValues((current) => ({ ...current, color }))}
                className="sr-only"
                aria-label={color}
              />
              {values.color === color ? <CheckIcon className="size-5" aria-hidden /> : null}
            </label>
          ))}
        </div>
      </fieldset>

      {error ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {f.errors[error]}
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
