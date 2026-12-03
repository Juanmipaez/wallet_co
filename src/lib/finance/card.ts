import type { CardSettings } from "./engine-settings";

/**
 * How many installments a new purchase on a card starts with (SPEC §5.3,
 * §8.1 (5)): the card's international default for an international purchase
 * when it has one, otherwise its default. A card that isn't set up (null
 * settings) starts at 1.
 */
export function defaultInstallments(settings: CardSettings | null, isInternational: boolean): number {
  if (!settings) return 1;
  if (isInternational && settings.default_installments_international !== undefined) {
    return settings.default_installments_international;
  }
  return settings.default_installments;
}
