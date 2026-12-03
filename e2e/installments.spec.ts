import { expect, test, type Locator, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const q = m.quickAdd;
const t = m.transactions;

/** COP pesos → the app's display text, e.g. -50000 → "-$ 50.000". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");
const cuotas = (count: number) => format(t.installments, { count });

// Its own user: the card's defaults and the account order must be known.
test.use({ storageState: { cookies: [], origins: [] } });

async function openQuickAdd(page: Page): Promise<Locator> {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  return sheet;
}

/** Types "<thousands>k" on the pad and picks Mercado (through "Más": no usage yet). */
async function amountAndCategory(sheet: Locator, thousands: string) {
  for (const key of [...thousands]) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.keys.thousands, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
}

async function save(page: Page, sheet: Locator) {
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
}

/** The Activity row of an expense, found by its amount. */
function row(page: Page, pesos: number) {
  return page
    .getByRole("link", { name: /Mercado/ })
    .filter({ hasText: cop(pesos) })
    .filter({ visible: true });
}

test("a card expense saves its installments (#38)", async ({ page, request }) => {
  await signUpAndOnboard(page, request, `e2e-cuotas-${test.info().project.name}-${Date.now()}@example.test`);

  // A card that defaults to 12 installments, 36 for international purchases.
  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill("Visa e2e");
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.card.statementDay, { exact: true }).fill("30");
  await page.getByLabel(f.card.dueDay, { exact: true }).fill("15");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("12");
  await page.getByText(f.card.advanced, { exact: true }).click();
  await page.getByLabel(f.card.defaultInstallmentsInternational, { exact: true }).fill("36");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  // Created second, so the card stays quick-add's default account.
  await createAccount(page, "Efectivo e2e", "COP", "100k");

  // The 3-tap flow is unchanged: amount, category, save. The card's default applies.
  let sheet = await openQuickAdd(page);
  await amountAndCategory(sheet, "50");
  await save(page, sheet);
  await page.goto("/activity");
  await expect(row(page, -50_000)).toContainText(cuotas(12));

  // In the expander: international switches to its default; a pick wins.
  sheet = await openQuickAdd(page);
  await amountAndCategory(sheet, "80");
  await sheet.getByRole("button", { name: q.optionsCard, exact: true }).click();
  const count = sheet.getByLabel(q.installments, { exact: true });
  await expect(count).toHaveValue("12");
  await sheet.getByLabel(q.international, { exact: true }).check();
  await expect(count).toHaveValue("36");
  await count.selectOption("24");
  await sheet.getByRole("button", { name: q.back, exact: true }).click();
  await save(page, sheet);
  await page.goto("/activity");
  await expect(row(page, -80_000)).toContainText(cuotas(24));

  // One installment is the usual case: Activity doesn't mention it.
  sheet = await openQuickAdd(page);
  await amountAndCategory(sheet, "20");
  await sheet.getByRole("button", { name: q.optionsCard, exact: true }).click();
  await sheet.getByLabel(q.installments, { exact: true }).selectOption("1");
  await sheet.getByRole("button", { name: q.back, exact: true }).click();
  await save(page, sheet);
  await page.goto("/activity");
  await expect(row(page, -20_000)).toBeVisible();
  await expect(row(page, -20_000)).not.toContainText(cuotas(1));

  // The full form opens with what was saved, and saves a change.
  await row(page, -80_000).click();
  const formCount = page.getByLabel(t.form.installments, { exact: true });
  await expect(formCount).toHaveValue("24");
  await expect(page.getByLabel(t.form.international, { exact: true })).toBeChecked();
  await formCount.selectOption("3");
  await page.getByRole("button", { name: t.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await expect(row(page, -80_000)).toContainText(cuotas(3));

  // Not a card: no installments in the expander.
  sheet = await openQuickAdd(page);
  await sheet.getByRole("button", { name: "Visa e2e" }).click();
  await sheet.getByRole("button", { name: "Efectivo e2e" }).click();
  await sheet.getByRole("button", { name: q.options, exact: true }).click();
  await expect(sheet.getByLabel(q.note, { exact: true })).toBeVisible();
  await expect(sheet.getByLabel(q.installments, { exact: true })).toHaveCount(0);
});
