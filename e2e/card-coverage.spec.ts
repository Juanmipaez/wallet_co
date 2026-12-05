import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { formatMoney, minor } from "@/lib/finance/money";
import { cycleOf } from "@/lib/finance/statement";
import { formatRateDate } from "@/lib/fx/notes";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const b = m.budget;
const c = b.cards;
const e = b.expected;
const q = m.quickAdd;

// Its own user: coverage depends on exactly these accounts.
test.use({ storageState: { cookies: [], origins: [] } });

/** COP pesos → the app's display text. */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

/** A card opened today owing `debt`, statement on the 20th, due on the 5th. */
async function createCard(page: Page, name: string, debt: string, today: string) {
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

function card(page: Page, name: string) {
  return page.getByTestId("card-coverage").filter({ hasText: name });
}

/** Records a transfer from the default account to `to` through quick-add. */
async function quickTransfer(page: Page, keys: string[], to: string) {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await sheet.getByText(q.transfer, { exact: true }).click();
  for (const key of keys) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("group", { name: q.to }).getByRole("button", { name: to, exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(sheet).toBeHidden();
}

test("each card's next payment shows whether there's money for it (#56)", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  const settings = parseCardSettings({ statement_day: 20, due_day: 5 });
  if (!settings) throw new Error("bad test settings");
  // Debt the card had when added is billed by the statement of its opening date (#56).
  const cycle = cycleOf(today, settings);
  const date = (value: string) => formatRateDate(value, today, "es-CO");

  await signUpAndOnboard(page, request, `e2e-card-coverage-${test.info().project.name}-${Date.now()}@example.test`);
  await createAccount(page, "Caja menor", "COP", "500k");
  await createCard(page, "Visa cobertura", "300k", today);

  await page.goto("/budget");
  const visa = card(page, "Visa cobertura");
  await expect(visa).toHaveAttribute("data-state", "covered");
  await expect(visa).toContainText(cop(300_000));
  await expect(visa).toContainText(format(c.due, { date: date(cycle.due) }));
  await expect(visa).toContainText(format(c.projected, { date: date(cycle.statement) }));
  await expect(visa).toContainText(c.covered);

  // A payment lowers what's owed (and the cash).
  await quickTransfer(page, ["1", "0", "0", q.keys.thousands], "Visa cobertura");
  await page.goto("/budget");
  await expect(visa).toContainText(cop(200_000));
  await expect(visa).toHaveAttribute("data-state", "covered");

  // A second card due the same day: 400.000 cash for 600.000 owed.
  await createCard(page, "Master cobertura", "400k", today);
  await page.goto("/budget");
  const master = card(page, "Master cobertura");
  // Visa: 400.000 − Master's 400.000 = 0 for 200.000. Master: 400.000 − 200.000 = 200.000 for 400.000.
  await expect(visa).toHaveAttribute("data-state", "short");
  await expect(visa).toContainText(format(c.short, { amount: cop(200_000) }));
  await expect(master).toHaveAttribute("data-state", "short");
  await expect(master).toContainText(format(c.short, { amount: cop(200_000) }));

  // Expected income by the due date makes up the difference.
  await page.getByRole("link", { name: e.add, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget/expected/new");
  await page.getByLabel(e.form.amount).filter({ visible: true }).fill("250k");
  await page.getByLabel(e.form.note).filter({ visible: true }).fill("Prima");
  await page.getByRole("button", { name: e.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget");
  await expect(visa).toHaveAttribute("data-state", "expected");
  await expect(visa).toContainText(c.coveredWithExpected);
  await expect(master).toHaveAttribute("data-state", "expected");

  // Tapping a card opens its statements.
  await visa.getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Visa cobertura" })).toBeVisible();
});
