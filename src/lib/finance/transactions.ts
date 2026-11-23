import { minor, type Minor } from "./money";

/** The kinds a user records by hand in #19 (transfers: #21, adjustments: reconcile). */
export const ENTRY_KINDS = ["expense", "income"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/**
 * The form takes a positive amount; the sign comes from the kind
 * (SPEC §5.1: positive = money into the account, negative = out).
 */
export function signedAmount(kind: EntryKind, magnitude: Minor): Minor {
  if (magnitude <= 0n) throw new RangeError("An entry amount must be positive");
  return kind === "expense" ? minor(-magnitude) : magnitude;
}

/** Inverse of `signedAmount`, to pre-fill the edit form. */
export function entryFromAmount(amount: Minor): { kind: EntryKind; magnitude: Minor } {
  return amount < 0n
    ? { kind: "expense", magnitude: minor(-amount) }
    : { kind: "income", magnitude: amount };
}
