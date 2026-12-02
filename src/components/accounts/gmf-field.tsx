"use client";

import type { Messages } from "@/lib/i18n";

/** "This account charges the 4×1000" (SPEC §6.4). Checked = not exempt. */
export function GmfField({
  checked,
  onChange,
  messages: f,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  messages: Messages["accounts"]["form"]["gmf"];
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-2 text-sm font-medium">{f.title}</legend>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="size-5 accent-foreground"
          aria-describedby="gmf-hint"
        />
        {f.pays}
      </label>
      <p id="gmf-hint" className="text-xs text-muted-foreground">
        {checked ? f.paysHint : f.exemptHint}
      </p>
    </fieldset>
  );
}
