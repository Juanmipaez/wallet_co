import { describe, expect, it } from "vitest";

import { ENGINE_FORM_DEFAULTS } from "@/lib/accounts/schemas";
import { getMessages } from "@/lib/i18n";

import {
  findPresetProduct,
  parsePresetAccounts,
  parsePresetRow,
  parsePresets,
  presetAccountName,
  presetEngineFormValues,
  presetFormFields,
} from "./schemas";

// Rows shaped like the seed in the institution_presets migration (made-up values).
const BBVA_ROW = {
  code: "bbva",
  name: "BBVA",
  country: "CO",
  color: "#004481",
  logo_url: null,
  defaults: {
    products: [
      { type: "savings", engine_settings: {} },
      {
        type: "credit_card",
        engine_settings: { default_installments: 12, default_installments_international: 36 },
      },
    ],
  },
};

const NU_ROW = {
  code: "nu",
  name: "Nu",
  country: "CO",
  color: "#820AD1",
  logo_url: null,
  defaults: {
    products: [{ type: "savings", engine_settings: { interest_enabled: true, day_count: 365 } }],
  },
};

const NEQUI_ROW = {
  code: "nequi",
  name: "Nequi",
  country: "CO",
  color: "#da0081",
  logo_url: null,
  defaults: { products: [{ type: "wallet", engine_settings: {} }] },
};

const withDefaults = (defaults: unknown) => ({ ...BBVA_ROW, defaults });

describe("parsePresetRow", () => {
  it("reads a preset with its products and the country's currency", () => {
    const preset = parsePresetRow(BBVA_ROW);
    expect(preset).toEqual({
      code: "bbva",
      name: "BBVA",
      color: "#004481",
      logoUrl: null,
      currency: "COP",
      products: [
        {
          type: "savings",
          engine: { kind: "interest", settings: { interest_enabled: false, day_count: 365 } },
        },
        {
          type: "credit_card",
          engine: {
            kind: "card",
            settings: {
              default_installments: 12,
              default_installments_international: 36,
              interest_day_count: 365,
              interest_count_inclusive: true,
            },
          },
        },
      ],
    });
  });

  it("lower-cases the color so it matches the form's swatches", () => {
    expect(parsePresetRow(NU_ROW)?.color).toBe("#820ad1");
  });

  it("drops per-customer card fields and rates a preset should never set", () => {
    const preset = parsePresetRow(
      withDefaults({
        products: [
          {
            type: "credit_card",
            engine_settings: { statement_day: 30, due_day: 15, card_last4: "1234", rate_ea: "0.29" },
          },
        ],
      }),
    );
    expect(preset?.products[0]?.engine).toEqual({
      kind: "card",
      settings: { default_installments: 1, interest_day_count: 365, interest_count_inclusive: true },
    });
  });

  it("gives manual types no engine settings", () => {
    const preset = parsePresetRow(
      withDefaults({ products: [{ type: "cdt", engine_settings: { interest_enabled: true } }] }),
    );
    expect(preset?.products).toEqual([{ type: "cdt", engine: { kind: null } }]);
  });

  it.each([
    ["no products", { products: [] }],
    ["not a products list", {}],
    ["an unknown account type", { products: [{ type: "crypto", engine_settings: {} }] }],
    [
      "invalid installments",
      { products: [{ type: "credit_card", engine_settings: { default_installments: 60 } }] },
    ],
    [
      "an invalid day count",
      { products: [{ type: "savings", engine_settings: { day_count: 300 } }] },
    ],
    [
      "the same type twice",
      {
        products: [
          { type: "savings", engine_settings: {} },
          { type: "savings", engine_settings: {} },
        ],
      },
    ],
  ])("rejects a preset with %s", (_case, defaults) => {
    expect(parsePresetRow(withDefaults(defaults))).toBeNull();
  });

  it("rejects bad codes, colors and countries without a currency", () => {
    expect(parsePresetRow({ ...BBVA_ROW, code: "BBVA" })).toBeNull();
    expect(parsePresetRow({ ...BBVA_ROW, color: "blue" })).toBeNull();
    expect(parsePresetRow({ ...BBVA_ROW, country: "MX" })).toBeNull();
  });
});

describe("parsePresets", () => {
  it("keeps the valid rows in order and skips the rest", () => {
    const presets = parsePresets([NU_ROW, withDefaults({ products: [] }), NEQUI_ROW]);
    expect(presets.map((p) => p.code)).toEqual(["nu", "nequi"]);
  });
});

describe("findPresetProduct", () => {
  const presets = parsePresets([BBVA_ROW, NEQUI_ROW]);

  it("finds a preset's product by type", () => {
    expect(findPresetProduct(presets, "bbva", "credit_card")?.product.type).toBe("credit_card");
  });

  it("is null for an unknown preset or a type it doesn't offer", () => {
    expect(findPresetProduct(presets, "nu", "savings")).toBeNull();
    expect(findPresetProduct(presets, "nequi", "credit_card")).toBeNull();
  });
});

describe("presetAccountName", () => {
  const [bbva, nequi] = parsePresets([BBVA_ROW, NEQUI_ROW]);

  it("adds the type when the institution has several products", () => {
    expect(presetAccountName(bbva!, "credit_card", getMessages("es-CO").accounts.types)).toBe(
      "BBVA Tarjeta de crédito",
    );
    expect(presetAccountName(bbva!, "savings", getMessages("en").accounts.types)).toBe(
      "BBVA Savings",
    );
  });

  it("is just the institution's name when it has one product", () => {
    expect(presetAccountName(nequi!, "wallet", getMessages("es-CO").accounts.types)).toBe("Nequi");
  });
});

describe("presetEngineFormValues", () => {
  const [bbva, nu, nequi] = parsePresets([BBVA_ROW, NU_ROW, NEQUI_ROW]);

  it("fills the BBVA card installments (SPEC §5.3: 12, international 36) and leaves the days blank", () => {
    const card = bbva!.products.find((p) => p.type === "credit_card")!;
    expect(presetEngineFormValues(card)).toEqual({
      ...ENGINE_FORM_DEFAULTS,
      defaultInstallments: "12",
      defaultInstallmentsInternational: "36",
      statementDay: "",
      dueDay: "",
    });
  });

  it("turns interest on for Nu savings", () => {
    expect(presetEngineFormValues(nu!.products[0]!)).toEqual({
      ...ENGINE_FORM_DEFAULTS,
      interestEnabled: true,
      dayCount: "365",
    });
  });

  it("gives the form defaults to products with nothing to pre-fill", () => {
    expect(presetEngineFormValues(nequi!.products[0]!)).toEqual(ENGINE_FORM_DEFAULTS);
  });
});

describe("presetFormFields", () => {
  it("fills name, type, currency, the bank's color and settings, and remembers the preset", () => {
    const [nu] = parsePresets([NU_ROW]);
    expect(presetFormFields(nu!, nu!.products[0]!, getMessages("es-CO").accounts.types)).toEqual({
      name: "Nu",
      type: "savings",
      currency: "COP",
      color: "#820ad1",
      engine: { ...ENGINE_FORM_DEFAULTS, interestEnabled: true },
      paysGmf: false,
      presetCode: "nu",
    });
  });
});

describe("parsePresetAccounts", () => {
  const presets = parsePresets([BBVA_ROW, NU_ROW, NEQUI_ROW]);
  const types = getMessages("es-CO").accounts.types;
  const choice = (over: Partial<Parameters<typeof parsePresetAccounts>[1][number]>) => ({
    presetCode: "nequi",
    type: "wallet" as const,
    amount: "",
    statementDay: "",
    dueDay: "",
    ...over,
  });

  it("builds each account with the form's rules: debts negative, cards with their days", () => {
    const result = parsePresetAccounts(
      presets,
      [
        choice({ amount: "150k" }),
        choice({
          presetCode: "bbva",
          type: "credit_card",
          amount: "561.905",
          statementDay: "30",
          dueDay: "15",
        }),
      ],
      types,
      "2026-12-30",
    );
    expect(result).toEqual({
      ok: true,
      data: [
        {
          name: "Nequi",
          type: "wallet",
          currency: "COP",
          openingBalance: 15_000_000n,
          openingDate: "2026-12-30",
          color: "#da0081",
          engineSettings: { interest_enabled: false, day_count: 365 },
          gmfExempt: true,
          presetCode: "nequi",
        },
        {
          name: "BBVA Tarjeta de crédito",
          type: "credit_card",
          currency: "COP",
          openingBalance: -56_190_500n,
          openingDate: "2026-12-30",
          color: "#004481",
          engineSettings: {
            statement_day: 30,
            due_day: 15,
            default_installments: 12,
            default_installments_international: 36,
            interest_day_count: 365,
            interest_count_inclusive: true,
          },
          gmfExempt: true,
          presetCode: "bbva",
        },
      ],
    });
  });

  it("treats an empty balance as zero", () => {
    const result = parsePresetAccounts(presets, [choice({})], types, "2026-12-30");
    expect(result.ok && result.data[0]?.openingBalance).toBe(0n);
  });

  const bbvaCard = { presetCode: "bbva", type: "credit_card" } as const;

  it.each([
    ["a card without its statement day", choice({ ...bbvaCard, dueDay: "15" }), "invalidStatementDay"],
    ["a card without its due day", choice({ ...bbvaCard, statementDay: "30" }), "invalidDueDay"],
    ["a bad amount", choice({ presetCode: "nu", type: "savings", amount: "x" }), "invalidAmount"],
    ["a product the preset doesn't offer", choice({ type: "credit_card" }), "generic"],
    ["an unknown preset", choice({ presetCode: "no_bank" }), "generic"],
  ] as const)("reports %s with its index", (_case, bad, error) => {
    expect(parsePresetAccounts(presets, [choice({}), bad], types, "2026-12-30")).toEqual({
      ok: false,
      error: { index: 1, error },
    });
  });

  it("rejects the same product twice", () => {
    expect(parsePresetAccounts(presets, [choice({}), choice({})], types, "2026-12-30")).toEqual({
      ok: false,
      error: { index: 1, error: "generic" },
    });
  });
});
