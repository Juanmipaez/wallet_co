import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { addDays } from "@/lib/finance/dates";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

/**
 * The README screenshots (`pnpm screenshots`, see playwright.screenshots.config.ts).
 * Builds a demo user through the real UI, with made-up data only, then
 * captures Home, quick-add, a card's page and Budget for each color scheme.
 */

const a = m.accounts;
const f = a.form;
const q = m.quickAdd;
const r = m.accountDetail.rates;
const b = m.budget;

const SAVINGS = "Cuenta de ahorros";
const POCKET = "Cajita";
const CARD = "Visa";
const CASH = "Bolsillo";
const ACCOUNTS = [SAVINGS, POCKET, CARD, CASH];

// Hides the Next.js dev-mode badge, which isn't part of the app.
const HIDE_DEV_BADGE = "nextjs-portal { display: none !important; }";

test.use({ storageState: { cookies: [], origins: [] } });
// Sign-up plus about a dozen form submissions against `next dev`.
test.setTimeout(240_000);

async function openAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function addRate(page: Page, account: string, rate: string, from: string) {
  await openAccount(page, account);
  await page.getByRole("button", { name: r.addFirst }).click();
  await page.getByLabel(r.rate, { exact: true }).fill(rate);
  await page.getByLabel(r.effectiveFrom, { exact: true }).fill(from);
  await page.getByRole("button", { name: r.save }).click();
  await expect(page.getByRole("button", { name: r.addFirst })).toBeHidden();
}

/** Opens quick-add, picks `account`, types `keys` and picks `category` (through "Más"). */
async function fillQuickAdd(page: Page, account: string, keys: string[], category: string) {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: new RegExp(`^(${ACCOUNTS.join("|")})$`) }).click();
  await sheet.getByRole("button", { name: new RegExp(`^${account}`) }).click();
  for (const key of keys) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: category, exact: true }).click();
  return sheet;
}

async function expense(page: Page, account: string, keys: string[], category: string) {
  const sheet = await fillQuickAdd(page, account, keys, category);
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
}

/** "185k" → the pad keys 1, 8, 5, mil (k). */
const k = (thousands: string) => [...thousands, q.keys.thousands];

async function assign(page: Page, category: string, amount: string) {
  const field = page.getByLabel(format(b.assignLabel, { category }), { exact: true });
  await field.fill(amount);
  await field.press("Enter");
  await expect(page.getByText(b.saving)).toBeHidden();
}

async function shoot(page: Page, name: string) {
  const scheme = test.info().project.name;
  await page.waitForLoadState("networkidle");
  await page.screenshot({
    path: `docs/screenshots/${name}-${scheme}.png`,
    animations: "disabled",
    caret: "hide",
    style: HIDE_DEV_BADGE,
  });
}

test("README screenshots", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  const opened = addDays(today, -20);
  // The card's last statement closed a few days ago, so its page shows both
  // the last statement and the current cycle.
  const lastStatement = addDays(today, -4);
  const statementDay = lastStatement.slice(8, 10).replace(/^0/, "");

  const email = `readme-${test.info().project.name}-${Date.now()}@example.test`;
  await signUpAndOnboard(page, request, email, "Ana");

  // Accounts: the first one is quick-add's default.
  await createAccount(page, SAVINGS, "COP", "3.2m", opened);

  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill(POCKET);
  await page.getByText(a.types.savings, { exact: true }).click();
  await page.getByLabel(f.balance).fill("5m");
  await page.getByLabel(f.date).fill(opened);
  await page.getByLabel(f.interest.enabled).check();
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  await addRate(page, POCKET, "9,35", opened);

  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill(CARD);
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.debt).fill("0");
  await page.getByLabel(f.date).fill(opened);
  await page.getByLabel(f.card.statementDay, { exact: true }).fill(statementDay);
  await page.getByLabel(f.card.dueDay, { exact: true }).fill("28");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("1");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  await addRate(page, CARD, "29,21", opened);

  await createAccount(page, CASH, "COP", "150k", opened);

  // A laptop on the card, deferred to 12 installments in the last cycle.
  const sheet = await fillQuickAdd(page, CARD, k("2400"), "Compras");
  await sheet.getByRole("button", { name: q.optionsCard }).click();
  await sheet.getByLabel(q.installments, { exact: true }).selectOption("12");
  await sheet.getByLabel(q.date, { exact: true }).fill(addDays(lastStatement, -6));
  await sheet.getByRole("button", { name: q.back }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();

  // Everyday spending.
  await expense(page, SAVINGS, k("185"), "Mercado");
  await expense(page, CARD, k("48"), "Restaurantes y domicilios");
  await expense(page, CASH, k("12"), "Transporte");
  await expense(page, CARD, k("35"), "Suscripciones");
  await expense(page, SAVINGS, k("1200"), "Vivienda");

  // A plan for the month (Compras covers the laptop: the budget counts a
  // purchase in installments in full, the month it's made).
  await page.goto("/budget");
  for (const [category, amount] of [
    ["Vivienda", "1.2m"],
    ["Mercado", "600k"],
    ["Restaurantes y domicilios", "250k"],
    ["Transporte", "150k"],
    ["Suscripciones", "60k"],
    ["Compras", "2.5m"],
  ] as const) {
    await assign(page, category, amount);
  }

  await page.goto("/");
  await shoot(page, "home");

  await fillQuickAdd(page, CARD, k("45"), "Restaurantes y domicilios");
  await shoot(page, "quick-add");

  // Scrolled to the statements and installments, the card-specific part.
  await openAccount(page, CARD);
  await page
    .getByRole("region", { name: m.accountDetail.card.lastStatement.title })
    .evaluate((section) => window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY - 72));
  await shoot(page, "card");

  await page.goto("/budget");
  await shoot(page, "budget");
});
