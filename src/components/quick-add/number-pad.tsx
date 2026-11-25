"use client";

import { DeleteIcon, DivideIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import type { Messages } from "@/lib/i18n";
import type { PadKey } from "@/lib/transactions/pad";

const KEY =
  "flex h-12 items-center justify-center rounded-xl bg-muted text-xl font-medium tabular-nums transition-[transform,background-color] outline-none select-none active:scale-95 active:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none motion-reduce:active:scale-100";
const OPERATOR = `${KEY} text-primary`;

/** Holding ⌫ this long clears the whole expression. */
const LONG_PRESS_MS = 500;

/**
 * Calculator-style pad (SPEC §8.1):
 *   7 8 9 ÷ / 4 5 6 × / 1 2 3 − / , 0 ⌫ + / 000 k m [save]
 * Save sits bottom-right, in the thumb zone.
 */
export function NumberPad({
  onKey,
  save,
  messages: k,
}: {
  onKey: (key: PadKey) => void;
  /** The save button, rendered in the last cell. */
  save: ReactNode;
  messages: Messages["quickAdd"]["keys"];
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const digit = (key: PadKey) => (
    <button key={key} type="button" className={KEY} onClick={() => onKey(key)}>
      {key}
    </button>
  );
  const operator = (key: PadKey, label: string, icon: ReactNode) => (
    <button key={key} type="button" className={OPERATOR} aria-label={label} onClick={() => onKey(key)}>
      {icon}
    </button>
  );

  return (
    <div className="grid grid-cols-4 gap-2">
      {digit("7")}
      {digit("8")}
      {digit("9")}
      {operator("÷", k.divide, <DivideIcon className="size-5" aria-hidden />)}
      {digit("4")}
      {digit("5")}
      {digit("6")}
      {operator("×", k.times, <XIcon className="size-5" aria-hidden />)}
      {digit("1")}
      {digit("2")}
      {digit("3")}
      {operator("−", k.minus, <MinusIcon className="size-5" aria-hidden />)}
      <button type="button" className={KEY} aria-label={k.comma} onClick={() => onKey(",")}>
        ,
      </button>
      {digit("0")}
      <button
        type="button"
        className={KEY}
        aria-label={k.backspace}
        onPointerDown={() => {
          longPressed.current = false;
          timer.current = setTimeout(() => {
            longPressed.current = true;
            onKey("C");
          }, LONG_PRESS_MS);
        }}
        onPointerUp={() => timer.current && clearTimeout(timer.current)}
        onPointerLeave={() => timer.current && clearTimeout(timer.current)}
        onClick={() => {
          if (!longPressed.current) onKey("⌫");
        }}
      >
        <DeleteIcon className="size-6" aria-hidden />
      </button>
      {operator("+", k.plus, <PlusIcon className="size-5" aria-hidden />)}
      <button type="button" className={`${KEY} text-base`} aria-label={k.tripleZero} onClick={() => onKey("000")}>
        000
      </button>
      <button type="button" className={`${KEY} text-base`} aria-label={k.thousands} onClick={() => onKey("k")}>
        k
      </button>
      <button type="button" className={`${KEY} text-base`} aria-label={k.millions} onClick={() => onKey("m")}>
        m
      </button>
      {save}
    </div>
  );
}
