/**
 * SPEC §6.3 fixture, shared by the card tests: the real BBVA Visa statement
 * with corte 30-09-2026 at 29,21 % E.A. Seventeen purchases at 12
 * installments, plus a 4.800 insurance charge at 1 installment, 0 % (its day
 * isn't on the statement: made up). Test data only.
 */
import { D } from "../decimal";
import { minor, type Minor } from "../money";
import type { CardPurchase } from "../statement";

/** COP pesos → minor units (centavos). */
export const cop = (pesos: number): Minor => minor(BigInt(pesos) * 100n);

export const BBVA_RATE = new D("0.2921");

export const BBVA_PURCHASES: CardPurchase[] = [
  [4, 110000], [5, 13750], [5, 7450], [9, 24640], [9, 40850], [12, 12100], [12, 3915],
  [13, 79500], [13, 85000], [13, 6698], [19, 4904], [20, 7917], [21, 54915], [22, 53604],
  [24, 32000], [27, 7980], [27, 4990],
].map(([day, pesos]) => ({
  date: `2026-09-${String(day).padStart(2, "0")}`,
  amount: cop(pesos!),
  installments: 12,
  rateEa: BBVA_RATE,
}));

export const INSURANCE: CardPurchase = { date: "2026-09-15", amount: cop(4800), installments: 1, rateEa: new D(0) };

export const BBVA_STATEMENT = [...BBVA_PURCHASES, INSURANCE];
