"use client";

import { CheckIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import type { Label } from "@/lib/db/labels";
import { format, type Messages } from "@/lib/i18n";
import {
  LABEL_NAME_MAX_LENGTH,
  MAX_LABELS_PER_TRANSACTION,
  labelKey,
} from "@/lib/labels/schemas";

const CHIP =
  "flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 aria-pressed:border-foreground aria-pressed:bg-muted aria-pressed:font-medium";

/**
 * Pick a transaction's labels: tap an existing one to toggle it, or type a new
 * name and add it. `value` holds names; new ones are created when the
 * transaction is saved (set_transaction_labels). Used by the full form and
 * quick-add.
 */
export function LabelPicker({
  id,
  labels,
  value,
  onChange,
  messages: m,
}: {
  /** For the input's id and label, unique on the page. */
  id: string;
  /** The user's labels, sorted. */
  labels: Label[];
  value: string[];
  onChange: (names: string[]) => void;
  messages: Messages["labels"]["picker"];
}) {
  const [draft, setDraft] = useState("");

  const selected = new Set(value.map(labelKey));
  const known = new Set(labels.map((label) => labelKey(label.name)));
  // Existing labels first, then the new names typed for this transaction.
  const chips: { name: string; color: string | null }[] = [
    ...labels,
    ...value.filter((name) => !known.has(labelKey(name))).map((name) => ({ name, color: null })),
  ];
  const full = value.length >= MAX_LABELS_PER_TRANSACTION;

  function toggle(name: string) {
    onChange(
      selected.has(labelKey(name))
        ? value.filter((other) => labelKey(other) !== labelKey(name))
        : [...value, name],
    );
  }

  function add() {
    const name = draft.trim();
    if (name === "") return;
    setDraft("");
    if (selected.has(labelKey(name)) || full) return;
    // Typing an existing name picks that label, with its spelling.
    const existing = labels.find((label) => labelKey(label.name) === labelKey(name));
    onChange([...value, existing?.name ?? name]);
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {m.label}
      </label>
      {chips.length > 0 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={m.label}>
          {chips.map((chip) => {
            const isSelected = selected.has(labelKey(chip.name));
            return (
              <button
                key={labelKey(chip.name)}
                type="button"
                aria-pressed={isSelected}
                disabled={!isSelected && full}
                onClick={() => toggle(chip.name)}
                className={CHIP}
              >
                {isSelected ? (
                  <CheckIcon className="size-4 shrink-0" aria-hidden />
                ) : (
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: chip.color ?? "var(--muted-foreground)" }}
                    aria-hidden
                  />
                )}
                <span className="truncate">{chip.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Input
          id={id}
          placeholder={m.placeholder}
          maxLength={LABEL_NAME_MAX_LENGTH}
          value={draft}
          disabled={full}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // Enter adds the label instead of submitting the form.
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          className="h-11 flex-1 text-base"
          autoComplete="off"
          enterKeyHint="done"
        />
        <button
          type="button"
          onClick={add}
          disabled={draft.trim() === "" || full}
          className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-input px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
        >
          <PlusIcon className="size-4" aria-hidden />
          {m.add}
        </button>
      </div>
      {full ? (
        <p className="text-xs text-muted-foreground">
          {format(m.limit, { count: MAX_LABELS_PER_TRANSACTION })}
        </p>
      ) : null}
    </div>
  );
}
