import { expect, test, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { m } from "./helpers/messages";

const a = m.accounts;
const d = m.accountDetail;
const r = d.reconcile;

/** COP pesos → the app's display text, e.g. -20000 → "-$ 20.000". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

/** The account page's balance. Earlier pages stay mounted but hidden, hence the filter. */
function balance(page: Page, pesos: number) {
  return page
    .getByText(cop(pesos), { exact: true })
    .filter({ visible: true })
    .and(page.locator("p"));
}

/** Rows of the account's list in "Ajustes", the reconcile category (not the Settings link). */
function adjustments(page: Page) {
  return page.locator('a[href^="/activity/"]').filter({ hasText: "Ajustes", visible: true });
}

async function openAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function reconcile(page: Page, label: string, typed: string) {
  await page.getByRole("link", { name: r.action }).click();
  await page.getByLabel(label).fill(typed);
}

// The shared user is enough: each test uses its own account.
test("reconciling a savings account posts the difference and remembers the date (#41)", async ({
  page,
}) => {
  const name = `Conciliar ${Date.now()}`;
  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill(name);
  await page.getByText(a.types.savings, { exact: true }).click();
  await page.getByLabel(a.form.balance).fill("1m");
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await openAccount(page, name);
  await expect(page.getByText(d.neverReconciled)).toBeVisible();

  // The bank says 1.050.000: +50.000.
  await reconcile(page, r.balance, "1.050.000");
  await expect(
    page.getByRole("heading", { name: format(r.title, { account: name }) }),
  ).toBeVisible();
  await expect(
    page.getByText(cop(1_000_000), { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByText(`+${cop(50_000)}`, { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText(format(r.adjustIn, { amount: cop(50_000) }))).toBeVisible();
  await page.getByRole("button", { name: r.confirm }).click();

  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(balance(page, 1_050_000)).toBeVisible();
  await expect(page.getByText(d.reconciledToday)).toBeVisible();
  await expect(adjustments(page)).toHaveCount(1);
  await expect(adjustments(page)).toContainText(cop(50_000));

  // Same balance again: nothing to post.
  await reconcile(page, r.balance, "1050000");
  await expect(page.getByText(r.matches)).toBeVisible();
  await page.getByRole("button", { name: r.confirm }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(balance(page, 1_050_000)).toBeVisible();
  await expect(adjustments(page)).toHaveCount(1);

  // The adjustment can't be edited, only deleted, which undoes it.
  await adjustments(page).click();
  await expect(page.getByText(m.transactions.form.reconcileHint)).toBeVisible();
  await expect(page.getByLabel(m.transactions.form.amount)).toHaveCount(0);
  await page.getByRole("button", { name: m.transactions.form.delete }).click();
  await page
    .getByRole("group", { name: m.transactions.form.delete })
    .getByRole("button", { name: m.transactions.form.deleteConfirm })
    .click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(balance(page, 1_000_000)).toBeVisible();
  await expect(adjustments(page)).toHaveCount(0);
});

test("on a card the user types what they owe (#41)", async ({ page }) => {
  const name = `Tarjeta conciliar ${Date.now()}`;
  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill(name);
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(a.form.debt).fill("500k");
  await page.getByLabel(a.form.card.statementDay, { exact: true }).fill("30");
  await page.getByLabel(a.form.card.dueDay, { exact: true }).fill("15");
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await openAccount(page, name);
  await expect(balance(page, -500_000)).toBeVisible();

  // The bank says you owe 520.000: −20.000.
  await reconcile(page, r.debt, "520k");
  await expect(
    page.getByText(cop(-520_000), { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByText(cop(-20_000), { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText(format(r.adjustOut, { amount: cop(20_000) }))).toBeVisible();
  await page.getByRole("button", { name: r.confirm }).click();

  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(balance(page, -520_000)).toBeVisible();
  await expect(adjustments(page)).toContainText(cop(-20_000));
});
