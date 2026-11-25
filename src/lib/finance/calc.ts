import { decimalToMinor, minorToDecimal, parseAmount, type Minor } from "./money";
import type { D } from "./decimal";

/** The quick-add pad's operators (SPEC §8.1). ASCII + - * / are accepted too. */
export const CALC_OPERATORS = ["+", "−", "×", "÷"] as const;
export type CalcOperator = (typeof CALC_OPERATORS)[number];

const ASCII: Readonly<Record<string, CalcOperator>> = { "-": "−", "*": "×", "/": "÷" };

export function isCalcOperator(value: string): value is CalcOperator {
  return (CALC_OPERATORS as readonly string[]).includes(value);
}

/** "25k+" → "25k": lets the pad preview a result while the user is mid-expression. */
export function trimTrailingOperator(expression: string): string {
  const trimmed = expression.trimEnd();
  const last = trimmed.at(-1) ?? "";
  return isCalcOperator(last) || last in ASCII ? trimmed.slice(0, -1) : trimmed;
}

/**
 * Splits "25k+3.500×2" into ["25k", "+", "3.500", "×", "2"]. Returns null if
 * operators and operands don't alternate (leading, trailing or doubled operators).
 */
function tokenize(expression: string): string[] | null {
  const tokens: string[] = [];
  let operand = "";
  for (const raw of expression.replace(/\s/g, "")) {
    const char = ASCII[raw] ?? raw;
    if (isCalcOperator(char)) {
      if (operand === "") return null;
      tokens.push(operand, char);
      operand = "";
    } else {
      operand += char;
    }
  }
  if (operand === "") return null;
  tokens.push(operand);
  return tokens;
}

/**
 * Evaluates a pad expression to a positive amount in minor units of `currency`.
 * Each operand is read like any typed amount (es-CO separators, k/m suffixes);
 * × and ÷ bind tighter than + and −, all left to right. The math is exact
 * (decimal.js) and rounds half-up to the currency's minor unit once, at the end.
 * Returns null for anything that isn't a complete, valid, positive amount.
 */
export function evaluateAmount(expression: string, currency: string): Minor | null {
  const tokens = tokenize(expression);
  if (tokens === null) return null;

  // Operands sit at even indexes, operators at odd ones.
  const values: D[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    const amount = parseAmount(tokens[i] ?? "", currency);
    if (amount === null) return null;
    values.push(minorToDecimal(amount, currency));
  }
  const operators = tokens.filter((_, i) => i % 2 === 1) as CalcOperator[];

  // Pass 1: × and ÷ collapse into terms. Pass 2: sum the terms with + and −.
  const terms: D[] = [values[0] as D];
  const signs: CalcOperator[] = [];
  for (const [i, operator] of operators.entries()) {
    const right = values[i + 1] as D;
    if (operator === "×" || operator === "÷") {
      const left = terms.pop() as D;
      if (operator === "÷" && right.isZero()) return null;
      terms.push(operator === "×" ? left.times(right) : left.dividedBy(right));
    } else {
      signs.push(operator);
      terms.push(right);
    }
  }
  const total = terms
    .slice(1)
    .reduce((sum, term, i) => (signs[i] === "+" ? sum.plus(term) : sum.minus(term)), terms[0] as D);

  if (total.lessThanOrEqualTo(0)) return null;
  return decimalToMinor(total, currency);
}
