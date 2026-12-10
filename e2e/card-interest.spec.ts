import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { addDays } from "@/lib/finance/dates";
import { D } from "@/lib/finance/decimal";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { formatMoney, minor } from "@/lib/finance/money";
import { eaToMv, formatPercent } from "@/lib/finance/rates";
import { cycleInterest, cycleOf } from "@/lib/finance/statement";
import { formatRateDate } from "@/lib/fx/notes";
import { format } from "@/lib/i18n";

import { runCron } from "./helpers/cron";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const q = m.quickAdd;
const t = m.transactions;
const r = m.accountDetail.rates;

// Its own user: the card's balance below must start from a known state.
test.use({ storageState: { cookies: [], origins: [] } });

/** The account page's balance. Earlier pages stay mounted but hidden, hence the filter. */
function balance(page: Page, text: string) {
  return page.getByText(text, { exact: true }).filter({ visible: true }).and(page.locator("p"));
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

const interestRows = (page: Page) =>
  page.getByText("Intereses y comisiones", { exact: true }).filter({ visible: true });

test("the nightly job posts a card statement's installment interest once (#39)", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  // The statement closed two days ago, so it's on or before the job's "yesterday".
  const statement = addDays(today, -2);
  const statementDay = Number(statement.slice(8, 10));
  const opened = addDays(statement, -10);
  const bought = addDays(statement, -5);
  await signUpAndOnboard(page, request, `e2e-card-interest-${test.info().project.name}-${Date.now()}@example.test`);

  // A made-up card at 12 installments, opened with nothing owed.
  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill("Visa interés e2e");
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.debt).fill("0");
  await page.getByLabel(f.date).fill(opened);
  await page.getByLabel(f.card.statementDay, { exact: true }).fill(String(statementDay));
  await page.getByLabel(f.card.dueDay, { exact: true }).fill("15");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("12");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  // 29,21 % E.A. from the opening date.
  await openAccount(page, "Visa interés e2e");
  await page.getByRole("button", { name: r.addFirst }).click();
  await page.getByLabel(r.rate, { exact: true }).fill("29,21");
  await page.getByLabel(r.effectiveFrom, { exact: true }).fill(opened);
  await page.getByRole("button", { name: r.save }).click();
  const ea = new D("0.2921");
  await expect(
    page.getByText(format(r.current, { ea: formatPercent(ea, "es-CO"), mv: formatPercent(eaToMv(ea), "es-CO") }), {
      exact: true,
    }),
  ).toBeVisible();

  // A 1.000.000 purchase at the card's 12 installments, then backdated into the cycle.
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  for (const key of ["1", "0", "0", "0"]) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.keys.thousands, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();

  const purchase = formatMoney(minor(-100_000_000n), "COP", "es-CO");
  await page.goto("/activity");
  await page.getByRole("link", { name: /Mercado/ }).filter({ hasText: purchase }).filter({ visible: true }).click();
  await page.getByLabel(t.form.date, { exact: true }).fill(bought);
  await page.getByRole("button", { name: t.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");

  // The cycle's interest, with the same engine the job uses (00 DE 12: 6 days, inclusive).
  const settings = parseCardSettings({ statement_day: statementDay, due_day: 15, default_installments: 12 })!;
  const interest = cycleInterest(
    [{ date: bought, amount: minor(100_000_000n), installments: 12, rateEa: ea }],
    cycleOf(statement, settings),
    settings,
  );
  expect(interest).toBeGreaterThan(0n);
  const expected = formatMoney(minor(-100_000_000n - interest), "COP", "es-CO");

  await runCron(request, "/api/cron/engines");
  await openAccount(page, "Visa interés e2e");
  await expect(balance(page, expected)).toBeVisible();
  await expect(interestRows(page)).toHaveCount(1);

  // Running it again changes nothing.
  await runCron(request, "/api/cron/engines");
  await openAccount(page, "Visa interés e2e");
  await expect(balance(page, expected)).toBeVisible();
  await expect(interestRows(page)).toHaveCount(1);

  // Show the math (#42): the purchase's line and the statement's total.
  const c = m.transactions.math.card;
  await page.getByRole("link", { name: /Intereses y comisiones/ }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: m.transactions.math.title })).toBeVisible();
  const line = mathRow(page, `Mercado · ${formatRateDate(bought, today, "es-CO")} · ${format(c.installment, { k: "00", n: "12" })}`);
  await expect(line).toContainText(`× ${6} días =`);
  await expect(mathRow(page, c.rounded)).toContainText(formatMoney(minor(interest), "COP", "es-CO"));
  await expect(page.getByRole("note")).toHaveCount(0);
});
