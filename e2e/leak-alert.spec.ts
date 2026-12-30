import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { D } from "@/lib/finance/decimal";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { formatMoney, minor } from "@/lib/finance/money";
import { purchaseLifetimeInterest } from "@/lib/finance/statement";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const q = m.quickAdd;
const r = m.accountDetail.rates;
const c = m.accountDetail.card;

// Its own user: the card has no payment history, so it counts as paid in full.
test.use({ storageState: { cookies: [], origins: [] } });

async function openCard(page: Page) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: /Visa fugas e2e/ }).click();
  await expect(page.getByRole("heading", { name: "Visa fugas e2e" })).toBeVisible();
}

test("a purchase on installments shows the interest-leak alert until dismissed (#75)", async ({
  page,
  request,
}) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  await signUpAndOnboard(page, request, `e2e-leak-${test.info().project.name}-${Date.now()}@example.test`);

  // A new card (no statement due yet: nothing says the user doesn't pay in
  // full) that defaults to 12 installments, at 29,21 % E.A.
  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill("Visa fugas e2e");
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.debt).fill("0");
  await page.getByLabel(f.date).fill(today);
  await page.getByLabel(f.card.statementDay, { exact: true }).fill("30");
  await page.getByLabel(f.card.dueDay, { exact: true }).fill("15");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("12");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  // Created second, so the card stays quick-add's default account.
  await createAccount(page, "Efectivo fugas e2e", "COP", "100k");

  await openCard(page);
  await page.getByRole("button", { name: r.addFirst }).click();
  await page.getByLabel(r.rate, { exact: true }).fill("29,21");
  await page.getByLabel(r.effectiveFrom, { exact: true }).fill(today);
  await page.getByRole("button", { name: r.save }).click();
  await expect(page.getByRole("button", { name: r.addFirst })).toHaveCount(0);

  // No purchase yet: no alert.
  await expect(page.getByRole("region", { name: c.leak.title })).toHaveCount(0);

  // 1.200.000 today, on the card's default 12 installments (quick-add, 3 taps).
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  for (const key of ["1", "2", "0", "0"]) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.keys.thousands, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();

  // Expected interest, from the same engine the page uses.
  const settings = parseCardSettings({ statement_day: 30, due_day: 15, default_installments: 12 })!;
  const interest = purchaseLifetimeInterest(
    { date: today, amount: minor(120_000_000n), installments: 12, rateEa: new D("0.2921") },
    settings,
  );
  expect(interest > 0n).toBe(true);

  await openCard(page);
  const alerts = page.getByRole("region", { name: c.leak.title });
  await expect(alerts.getByTestId("leak-alert")).toHaveCount(1);
  await expect(alerts).toContainText(
    format(c.leak.message, { count: 12, amount: formatMoney(interest, "COP", "es-CO") }),
  );
  // A card without a preset shows no bank how-to.
  await expect(alerts).not.toContainText(c.leak.hints.bbva);

  // Dismissed: gone, also after a reload. The purchase is still on installments.
  await alerts.getByRole("button", { name: format(c.leak.dismissLabel, { purchase: "Mercado" }) }).click();
  await expect(page.getByRole("region", { name: c.leak.title })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Visa fugas e2e" })).toBeVisible();
  await expect(page.getByRole("region", { name: c.leak.title })).toHaveCount(0);
  await expect(page.getByRole("region", { name: c.installments.title }).getByRole("listitem")).toHaveCount(1);
});
