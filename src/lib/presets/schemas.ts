import { z } from "zod";

import type { Currency } from "@/config/app";
import {
  accountColorSchema,
  ENGINE_FORM_DEFAULTS,
  parseAccountForm,
  presetCodeSchema,
  type AccountErrorKey,
  type AccountFormData,
  type AccountFormInput,
  type EngineFormValues,
} from "@/lib/accounts/schemas";
import { ACCOUNT_TYPES, type AccountType } from "@/lib/finance/accounts";
import {
  cardSettingsSchema,
  engineKindOf,
  interestSettingsSchema,
  type InterestSettings,
} from "@/lib/finance/engine-settings";

/**
 * Institution presets (#74, SPEC §2 principle 5, §5.2): templates that only
 * pre-fill the account form. Rows come from `institution_presets`; `defaults`
 * is parsed here against the engine settings of SPEC §5.3.
 */

/** What a preset may set on a card: never the per-customer fields (days, limit, last 4). */
export const presetCardSettingsSchema = cardSettingsSchema.pick({
  default_installments: true,
  default_installments_international: true,
  interest_day_count: true,
  interest_count_inclusive: true,
});
export type PresetCardSettings = z.output<typeof presetCardSettingsSchema>;

export type PresetEngineSettings =
  | { kind: "interest"; settings: InterestSettings }
  | { kind: "card"; settings: PresetCardSettings }
  | { kind: null };

export type PresetProduct = { type: AccountType; engine: PresetEngineSettings };

export type InstitutionPreset = {
  code: string;
  name: string;
  color: string;
  logoUrl: string | null;
  /** The currency of the preset's country: accounts start in it. */
  currency: Currency;
  products: PresetProduct[];
};

/** Countries with presets, and the currency their accounts start in. */
const COUNTRY_CURRENCIES: Record<string, Currency> = { CO: "COP" };

const productSchema = z
  .object({ type: z.enum(ACCOUNT_TYPES), engine_settings: z.unknown() })
  .transform((product, ctx): PresetProduct => {
    const kind = engineKindOf(product.type);
    if (kind === null) return { type: product.type, engine: { kind: null } };

    if (kind === "interest") {
      const parsed = interestSettingsSchema.safeParse(product.engine_settings ?? {});
      if (parsed.success) return { type: product.type, engine: { kind, settings: parsed.data } };
    } else {
      const parsed = presetCardSettingsSchema.safeParse(product.engine_settings ?? {});
      if (parsed.success) return { type: product.type, engine: { kind, settings: parsed.data } };
    }
    ctx.addIssue({ code: "custom", message: `invalid ${kind} settings for ${product.type}` });
    return z.NEVER;
  });

export const presetDefaultsSchema = z.object({
  products: z
    .array(productSchema)
    .min(1)
    .refine((products) => new Set(products.map((p) => p.type)).size === products.length, {
      message: "one product per account type",
    }),
});

const presetRowSchema = z.object({
  code: presetCodeSchema,
  name: z.string().trim().min(1),
  country: z.string(),
  color: accountColorSchema,
  logo_url: z.string().nullable(),
  defaults: presetDefaultsSchema,
});

/** A preset row as the app uses it; null when the row is invalid (it's then not offered). */
export function parsePresetRow(row: unknown): InstitutionPreset | null {
  const parsed = presetRowSchema.safeParse(row);
  if (!parsed.success) return null;
  const currency = COUNTRY_CURRENCIES[parsed.data.country];
  if (!currency) return null;
  return {
    code: parsed.data.code,
    name: parsed.data.name,
    color: parsed.data.color,
    logoUrl: parsed.data.logo_url,
    currency,
    products: parsed.data.defaults.products,
  };
}

/** The valid presets, in the order given; invalid rows are skipped. */
export function parsePresets(rows: readonly unknown[]): InstitutionPreset[] {
  return rows.map(parsePresetRow).filter((preset) => preset !== null);
}

/** A preset and one of its products, or null if the preset doesn't offer that type. */
export function findPresetProduct(
  presets: readonly InstitutionPreset[],
  code: string,
  type: AccountType,
): { preset: InstitutionPreset; product: PresetProduct } | null {
  const preset = presets.find((p) => p.code === code);
  const product = preset?.products.find((p) => p.type === type);
  return preset && product ? { preset, product } : null;
}

/**
 * The default account name: the institution's, followed by the product's
 * type when the institution has several ("BBVA Tarjeta de crédito", "Nequi").
 */
export function presetAccountName(
  preset: InstitutionPreset,
  type: AccountType,
  typeLabels: Record<AccountType, string>,
): string {
  return preset.products.length > 1 ? `${preset.name} ${typeLabels[type]}` : preset.name;
}

/** The engine part of the account form, pre-filled from a preset product. */
export function presetEngineFormValues(product: PresetProduct): EngineFormValues {
  const { engine } = product;
  switch (engine.kind) {
    case "interest":
      return {
        ...ENGINE_FORM_DEFAULTS,
        interestEnabled: engine.settings.interest_enabled,
        dayCount: engine.settings.day_count === 360 ? "360" : "365",
      };
    case "card":
      return {
        ...ENGINE_FORM_DEFAULTS,
        defaultInstallments: String(engine.settings.default_installments),
        defaultInstallmentsInternational:
          engine.settings.default_installments_international === undefined
            ? ""
            : String(engine.settings.default_installments_international),
        interestDayCount: engine.settings.interest_day_count === 360 ? "360" : "365",
        interestCountInclusive: engine.settings.interest_count_inclusive,
      };
    case null:
      return ENGINE_FORM_DEFAULTS;
  }
}

/**
 * The account form's fields a preset product fills in (#74). Amount and date
 * stay as the user typed them; everything here stays editable.
 */
export type PresetFormFields = {
  name: string;
  type: AccountType;
  currency: Currency;
  color: string;
  engine: EngineFormValues;
  paysGmf: boolean;
  presetCode: string;
};

export function presetFormFields(
  preset: InstitutionPreset,
  product: PresetProduct,
  typeLabels: Record<AccountType, string>,
): PresetFormFields {
  return {
    name: presetAccountName(preset, product.type, typeLabels),
    type: product.type,
    currency: preset.currency,
    color: preset.color,
    engine: presetEngineFormValues(product),
    // The 4×1000 depends on which account the user marked exempt, not the bank.
    paysGmf: false,
    presetCode: preset.code,
  };
}

// ---------------------------------------------------------------------------
// Onboarding (#74): several accounts at once, each a preset product with the
// balance typed today (and, for cards, the two days only the user knows).
// ---------------------------------------------------------------------------

export const MAX_PRESET_ACCOUNTS = 20;

const presetAccountChoiceSchema = z.object({
  presetCode: presetCodeSchema,
  type: z.enum(ACCOUNT_TYPES),
  amount: z.string().max(40),
  statementDay: z.string().max(3),
  dueDay: z.string().max(3),
});
export type PresetAccountChoice = z.infer<typeof presetAccountChoiceSchema>;

export const presetAccountsInputSchema = z.object({
  accounts: z.array(presetAccountChoiceSchema).min(1).max(MAX_PRESET_ACCOUNTS),
});
export type PresetAccountsInput = z.input<typeof presetAccountsInputSchema>;

/** The account form input for one onboarding choice, or null if the preset doesn't offer it. */
export function presetChoiceFormInput(
  presets: readonly InstitutionPreset[],
  choice: PresetAccountChoice,
  typeLabels: Record<AccountType, string>,
  openingDate: string,
): AccountFormInput | null {
  const found = findPresetProduct(presets, choice.presetCode, choice.type);
  if (!found) return null;
  const fields = presetFormFields(found.preset, found.product, typeLabels);
  return {
    ...fields,
    amount: choice.amount,
    openingDate,
    engine: { ...fields.engine, statementDay: choice.statementDay, dueDay: choice.dueDay },
  };
}

export type PresetAccountsError = { index: number; error: AccountErrorKey };

/**
 * Validates every onboarding choice with the account form's own rules
 * (`parseAccountForm`). The first invalid one is reported by its index.
 */
export function parsePresetAccounts(
  presets: readonly InstitutionPreset[],
  choices: readonly PresetAccountChoice[],
  typeLabels: Record<AccountType, string>,
  openingDate: string,
): { ok: true; data: AccountFormData[] } | { ok: false; error: PresetAccountsError } {
  const seen = new Set<string>();
  const accounts: AccountFormData[] = [];
  for (const [index, choice] of choices.entries()) {
    const key = `${choice.presetCode}:${choice.type}`;
    const input = seen.has(key)
      ? null
      : presetChoiceFormInput(presets, choice, typeLabels, openingDate);
    if (!input) return { ok: false, error: { index, error: "generic" } };
    seen.add(key);
    const parsed = parseAccountForm(input);
    if (!parsed.ok) return { ok: false, error: { index, error: parsed.error } };
    accounts.push(parsed.data);
  }
  return { ok: true, data: accounts };
}
