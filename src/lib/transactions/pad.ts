import { isCalcOperator, type CalcOperator } from "@/lib/finance/calc";

/** Keys on the quick-add number pad (SPEC §8.1). "C" clears (long-press ⌫). */
export type PadKey =
  | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
  | "000" | "," | "k" | "m" | "⌫" | "C"
  | CalcOperator;

export const PAD_MAX_LENGTH = 40;

const isDigit = (char: string | undefined) => char !== undefined && char >= "0" && char <= "9";

/** The number being typed: everything after the last operator. */
function currentOperand(expression: string): string {
  const parts = expression.split(/[+−×÷]/);
  return parts.at(-1) ?? "";
}

/**
 * What a pad key does to the expression. Keeps it well-formed while typing:
 * one comma per number, k/m once right after a digit, no leading zeros, no
 * operator first or twice in a row (a new one replaces the old).
 */
export function applyPadKey(expression: string, key: PadKey): string {
  if (key === "C") return "";
  if (key === "⌫") return expression.slice(0, -1);

  const last = expression.at(-1);
  const operand = currentOperand(expression);
  const hasSuffix = /[km]$/.test(operand);

  let next = expression;
  if (isCalcOperator(key)) {
    if (expression === "") return expression;
    next = isCalcOperator(last ?? "") ? expression.slice(0, -1) + key : expression + key;
  } else if (hasSuffix) {
    // After "25k" only an operator (handled above) can follow.
    return expression;
  } else if (key === "k" || key === "m" || key === "000") {
    if (!isDigit(last)) return expression;
    // "0000" says nothing, and "1,5000" has more decimals than any currency.
    if (key === "000" && (operand === "0" || operand.includes(","))) return expression;
    next = expression + key;
  } else if (key === ",") {
    if (operand.includes(",")) return expression;
    next = expression + (operand === "" ? "0," : ",");
  } else {
    // A digit. "0" then a digit replaces the zero ("05" → "5").
    next = operand === "0" ? expression.slice(0, -1) + key : expression + key;
  }
  return next.length > PAD_MAX_LENGTH ? expression : next;
}
