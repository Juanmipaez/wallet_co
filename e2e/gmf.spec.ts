import { expect, test, type Page } from "@playwright/test";

import { D } from "@/lib/finance/decimal";
import { formatMoney, formatMoneyExact, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const q = m.quickAdd;

/** COP pesos → the app's display text, e.g. -400 → "-$ 400". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

/** Records an expense in "Mercado" through quick-add (the only account is the default). */
async function quickExpense(page: Page, keys: string[]) {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  for (const key of keys) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
}

/** The account page's balance. Earlier pages stay mounted but hidden, hence the filter. */
function balance(page: Page, pesos: number) {
  return page
    .getByText(cop(pesos), { exact: true })
    .filter({ visible: true })
    .and(page.locator("p"));
}

/** A "show the math" row (#42), found by its label. */
function mathRow(page: Page, label: string) {
  return page.locator("dl > div").filter({ visible: true }).filter({ has: page.getByText(label, { exact: true }) });
}

async function openAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test.describe("with its own user", () => {
  // The balances below must start from a known account.
  test.use({ storageState: { cookies: [], origins: [] } });

test("an account that charges the 4×1000 adds the fee to each expense (#36)", async ({
  page,
  request,
}) => {
  const user = `e2e-gmf-${test.info().project.name}-${Date.now()}@example.test`;
  await signUpAndOnboard(page, request, user);

  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill("Ahorros GMF");
  await page.getByText(a.types.savings, { exact: true }).click();
  await page.getByLabel(a.form.balance).fill("1m");
  await page.getByLabel(a.form.gmf.pays).check();
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  // 100.000 out → 400 of GMF: 1.000.000 − 100.400.
  await quickExpense(page, ["1", "0", "0", q.keys.thousands]);
  await openAccount(page, "Ahorros GMF");
  await expect(balance(page, 899_600)).toBeVisible();
  await expect(
    page.getByText(format(m.transactions.gmfFee, { amount: cop(-400) })).filter({ visible: true }),
  ).toBeVisible();

  // The fee shows under its expense, not as a transaction of its own.
  await page.goto("/activity");
  const rows = page.getByRole("link", { name: /Mercado/ }).filter({ visible: true });
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(
    format(m.transactions.gmfFee, { amount: cop(-400) }),
  );

  // Show the math (#42): from the expense to its fee, and back.
  const g = m.transactions.math.gmf;
  await rows.click();
  await page.getByRole("link", { name: format(g.link, { amount: cop(-400) }) }).click();
  await expect(page.getByRole("heading", { name: m.transactions.math.title })).toBeVisible();
  await expect(mathRow(page, g.outflow)).toContainText(cop(100_000));
  await expect(mathRow(page, g.exact)).toContainText(formatMoneyExact(new D(40_000), "COP", "es-CO"));
  await expect(mathRow(page, g.fee)).toContainText(cop(-400));
  await page.getByRole("link", { name: g.openOutflow }).click();
  await expect(page.getByRole("heading", { name: m.transactions.form.editTitle })).toBeVisible();

  // Marked exempt: new expenses pay nothing, the old fee stays.
  await openAccount(page, "Ahorros GMF");
  await page.getByRole("link", { name: m.accountDetail.edit }).click();
  await expect(page.getByLabel(a.form.gmf.pays)).toBeChecked();
  await page.getByLabel(a.form.gmf.pays).uncheck();
  await page.getByRole("button", { name: a.form.save }).click();
  await expect(page.getByRole("heading", { name: "Ahorros GMF" })).toBeVisible();

  await quickExpense(page, ["5", "0", q.keys.thousands]);
  await openAccount(page, "Ahorros GMF");
  await expect(balance(page, 849_600)).toBeVisible();
  await expect(
    page.getByText(format(m.transactions.gmfFee, { amount: cop(-400) })).filter({ visible: true }),
  ).toHaveCount(1);
});
});

test("the 4×1000 switch is only offered for COP savings, checking and wallets", async ({
  page,
}) => {
  // The shared user is enough: nothing is saved.
  await page.goto("/accounts/new");
  const pays = page.getByLabel(a.form.gmf.pays);

  await page.getByText(a.types.savings, { exact: true }).click();
  await expect(pays).toBeVisible();
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await expect(pays).toBeHidden();
  await page.getByText(a.types.wallet, { exact: true }).click();
  await page.getByText("USD", { exact: true }).click();
  await expect(pays).toBeHidden();
});
