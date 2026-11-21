import Decimal from "decimal.js";

/**
 * The one decimal.js configuration for the finance engine (finance rules):
 * 40 significant digits, half-up rounding. Import `D` from here, never
 * `decimal.js` directly.
 */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type D = InstanceType<typeof D>;
