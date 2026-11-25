import { toDbAmount, type Minor } from "@/lib/finance/money";

/**
 * Value for a `bigint` column in an insert/update. PostgREST accepts the exact
 * string; the generated types say `number`, hence the cast. Never pass a JS
 * number for money.
 */
export function dbBigint(value: Minor): number {
  return toDbAmount(value) as unknown as number;
}

/**
 * Value for a `numeric` column (e.g. an exchange rate) from an exact decimal
 * string. Same reason as `dbBigint`: the generated types say `number`.
 */
export function dbNumeric(value: string): number {
  if (!/^-?\d+(\.\d+)?$/.test(value)) throw new Error(`Not a decimal: ${value}`);
  return value as unknown as number;
}
