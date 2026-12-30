import { expect, test, type Page } from "@playwright/test";

import { formatMoney, minor, type Minor } from "@/lib/finance/money";

import { m } from "./helpers/messages";
import { signUp, signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const w = m.welcomeAccounts;
const d = m.accountDetail;

// Names the presets give in es-CO: the institution, plus the type when it has several.
const NU_SAVINGS = `Nu ${a.types.savings}`;
const BBVA_CARD = `BBVA ${a.types.credit_card}`;

// Its own user per test: these create accounts.
test.use({ storageState: { cookies: [], origins: [] } });

function email(kind: string): string {
  return `e2e-presets-${kind}-${test.info().project.name}-${Date.now()}@example.test`;
}

const money = (value: Minor) => formatMoney(value, "COP", "es-CO");

/** The account's row in the list: its balance and its color dot. */
async function expectAccountRow(page: Page, name: string, balance: Minor, rgb: string) {
  const row = page.getByRole("link", { name: new RegExp(name) });
  await expect(row).toContainText(money(balance));
  await expect(row.locator("span").first()).toHaveCSS("background-color", rgb);
}

async function openEditForm(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("link", { name: d.edit }).click();
}

test("onboarding creates the first accounts from bank presets", async ({ page, request }) => {
  await signUp(page, request, email("onboarding"));
  await page.getByLabel(m.welcome.nameLabel).fill("E2E");
  await page.getByRole("button", { name: m.welcome.submit }).click();

  await expect(page.getByRole("heading", { name: w.title })).toBeVisible();
  // Nothing ticked yet: nothing to create.
  await expect(page.getByRole("button", { name: w.submit })).toBeDisabled();

  const nu = page.getByRole("group", { name: NU_SAVINGS });
  await nu.getByRole("checkbox").check();
  await nu.getByLabel(w.balance).fill("2m");

  const bbva = page.getByRole("group", { name: BBVA_CARD });
  await bbva.getByRole("checkbox").check();
  await bbva.getByLabel(w.debt).fill("561.905");

  // A card needs its two days; the mistake shows next to it.
  await page.getByRole("button", { name: w.submit }).click();
  await expect(bbva.getByText(f.errors.invalidStatementDay)).toBeVisible();

  await bbva.getByLabel(w.statementDay).fill("30");
  await bbva.getByLabel(w.dueDay).fill("15");
  await page.getByRole("button", { name: w.submit }).click();
  await page.waitForURL((url) => url.pathname === "/");

  // Both accounts, in the banks' colors, with what's owed as a debt.
  await page.goto("/accounts");
  await expectAccountRow(page, NU_SAVINGS, minor(200_000_000n), "rgb(130, 10, 209)");
  await expectAccountRow(page, BBVA_CARD, minor(-56_190_500n), "rgb(0, 68, 129)");

  // The presets' settings: BBVA's installments, Nu's interest (its rate is the user's to add).
  await openEditForm(page, BBVA_CARD);
  await expect(page.getByLabel(f.card.statementDay, { exact: true })).toHaveValue("30");
  await expect(page.getByLabel(f.card.dueDay, { exact: true })).toHaveValue("15");
  await expect(page.getByLabel(f.card.defaultInstallments, { exact: true })).toHaveValue("12");

  await openEditForm(page, NU_SAVINGS);
  await expect(page.getByLabel(f.interest.enabled)).toBeChecked();
});

test("onboarding's first-accounts step can be skipped", async ({ page, request }) => {
  // signUpAndOnboard skips it and lands on Home.
  await signUpAndOnboard(page, request, email("skip"));
  await page.goto("/accounts");
  await expect(page.getByText(a.empty)).toBeVisible();

  // It's a one-off step, but going back to it does no harm.
  await page.goto("/welcome/accounts");
  await expect(page.getByRole("heading", { name: w.title })).toBeVisible();
});

test("a new account can start from a preset, and everything stays editable", async ({ page, request }) => {
  await signUpAndOnboard(page, request, email("form"));
  await page.goto("/accounts/new");

  // A bank with one product fills the form at once.
  await page.getByText("Nequi", { exact: true }).click();
  await expect(page.getByLabel(f.name)).toHaveValue("Nequi");
  await expect(page.getByRole("radio", { name: a.types.wallet })).toBeChecked();

  // A bank with several starts with the first; its products switch between them.
  await page.getByText("BBVA", { exact: true }).click();
  await expect(page.getByLabel(f.name)).toHaveValue(`BBVA ${a.types.savings}`);
  await page
    .getByRole("group", { name: f.preset.product })
    .getByText(a.types.credit_card, { exact: true })
    .click();
  await expect(page.getByLabel(f.name)).toHaveValue(BBVA_CARD);
  await expect(page.getByLabel(f.card.defaultInstallments, { exact: true })).toHaveValue("12");
  await expect(page.getByLabel(f.card.statementDay, { exact: true })).toHaveValue("");

  // Back to Nequi, renamed before saving.
  await page.getByText("Nequi", { exact: true }).click();
  await page.getByLabel(f.name).fill("Nequi e2e");
  await page.getByLabel(f.balance).fill("80k");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await expectAccountRow(page, "Nequi e2e", minor(8_000_000n), "rgb(218, 0, 129)");
});
