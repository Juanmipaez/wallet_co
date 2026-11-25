import { minor, type Minor } from "./money";

/** The kinds a user records with a category (adjustments come with reconcile). */
export const ENTRY_KINDS = ["expense", "income"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** What the kind toggle in quick-add and the full form offers (SPEC §8.1). */
export const FORM_KINDS = [...ENTRY_KINDS, "transfer"] as const;
export type FormKind = (typeof FORM_KINDS)[number];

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

/**
 * The two legs of a same-currency transfer (SPEC §5.2): the amount leaves the
 * "from" account and the same amount enters the "to" account, so they cancel out.
 */
export function transferLegs(magnitude: Minor): { from: Minor; to: Minor } {
  if (magnitude <= 0n) throw new RangeError("A transfer amount must be positive");
  return { from: minor(-magnitude), to: magnitude };
}
