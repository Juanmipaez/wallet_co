import { Label } from "@/components/ui/label";
import { MAX_INSTALLMENTS } from "@/lib/finance/engine-settings";

const COUNTS = Array.from({ length: MAX_INSTALLMENTS }, (_, index) => index + 1);

/**
 * Installments of a card expense (#38): how many cuotas, and whether it was an
 * international purchase. Shared by quick-add and the full form, which only
 * show it for an expense on a credit card.
 */
export function InstallmentsField({
  id,
  installments,
  isInternational,
  onInstallmentsChange,
  onInternationalChange,
  invalid,
  messages,
}: {
  id: string;
  installments: number;
  isInternational: boolean;
  onInstallmentsChange: (installments: number) => void;
  onInternationalChange: (isInternational: boolean) => void;
  invalid?: boolean;
  messages: { installments: string; international: string };
}) {
  return (
    <div className="grid grid-cols-2 items-end gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-count`}>{messages.installments}</Label>
        <select
          id={`${id}-count`}
          value={installments}
          onChange={(event) => onInstallmentsChange(Number(event.target.value))}
          className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30"
          aria-invalid={invalid}
        >
          {COUNTS.map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={isInternational}
          onChange={(event) => onInternationalChange(event.target.checked)}
          className="size-5 shrink-0 accent-foreground"
        />
        {messages.international}
      </label>
    </div>
  );
}
