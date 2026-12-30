"use client";

import type { AccountType } from "@/lib/finance/accounts";
import type { Messages } from "@/lib/i18n";
import type { InstitutionPreset } from "@/lib/presets/schemas";

const CHIP =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input px-4 text-sm transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50";

/**
 * "Start from a bank" (#74): picking an institution, then one of its products,
 * pre-fills the account form. "None" keeps what's typed and forgets the preset.
 */
export function PresetPicker({
  presets,
  selected,
  onSelect,
  messages: m,
  typeLabels,
}: {
  presets: readonly InstitutionPreset[];
  selected: { code: string; type: AccountType } | null;
  onSelect: (choice: { preset: InstitutionPreset; type: AccountType } | null) => void;
  messages: Messages["accounts"]["form"]["preset"];
  typeLabels: Messages["accounts"]["types"];
}) {
  const current = presets.find((preset) => preset.code === selected?.code) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{m.title}</legend>
        <p className="mb-1 text-xs text-muted-foreground">{m.hint}</p>
        <div className="flex flex-wrap gap-2">
          <label className={CHIP}>
            <input
              type="radio"
              name="preset"
              value=""
              checked={current === null}
              onChange={() => onSelect(null)}
              className="sr-only"
            />
            {m.none}
          </label>
          {presets.map((preset) => (
            <label key={preset.code} className={CHIP}>
              <input
                type="radio"
                name="preset"
                value={preset.code}
                checked={current?.code === preset.code}
                // A bank with several products starts with its first one.
                onChange={() => onSelect({ preset, type: preset.products[0]!.type })}
                className="sr-only"
              />
              <span
                className="size-3 shrink-0 rounded-full ring-1 ring-foreground/20"
                style={{ backgroundColor: preset.color }}
                aria-hidden
              />
              {preset.name}
            </label>
          ))}
        </div>
      </fieldset>

      {current && current.products.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{m.product}</legend>
          <div className="flex flex-wrap gap-2">
            {current.products.map((product) => (
              <label key={product.type} className={CHIP}>
                <input
                  type="radio"
                  name="preset-product"
                  value={product.type}
                  checked={selected?.type === product.type}
                  onChange={() => onSelect({ preset: current, type: product.type })}
                  className="sr-only"
                />
                {typeLabels[product.type]}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}
