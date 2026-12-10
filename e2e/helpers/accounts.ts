import { expect, type Page } from "@playwright/test";

import { m } from "./messages";

const a = m.accounts;

/** Creates a cash account through the form and waits for it in the list; `date` sets its opening date. */
export async function createAccount(page: Page, name: string, currency: string, balance: string, date?: string) {
  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill(name);
  await page.getByText(a.types.cash, { exact: true }).click();
  await page.getByText(currency, { exact: true }).click();
  await page.getByLabel(a.form.balance).fill(balance);
  if (date) await page.getByLabel(a.form.date).fill(date);
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  await expect(page.getByText(name)).toBeVisible();
}

/** A card opened today owing `debt`, statement on the 20th, due on the 5th. */
export async function createCard(page: Page, name: string, debt: string, today: string) {
  const f = a.form;
  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill(name);
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.debt).fill(debt);
  await page.getByLabel(f.date).fill(today);
  await page.getByLabel(f.card.statementDay, { exact: true }).fill("20");
  await page.getByLabel(f.card.dueDay, { exact: true }).fill("5");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("1");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
}
