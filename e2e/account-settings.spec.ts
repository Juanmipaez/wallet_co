import { expect, test, type Page } from "@playwright/test";

import { parseRateForm } from "@/lib/accounts/schemas";
import { todayInTimeZone } from "@/lib/dates";
import { D } from "@/lib/finance/decimal";
import { eaToMv, formatPercent } from "@/lib/finance/rates";
import { formatRateDate } from "@/lib/fx/notes";
import { format } from "@/lib/i18n";

import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const d = m.accountDetail;
const r = d.rates;

// Its own user per test: these create accounts, which would change the shared user's defaults.
test.use({ storageState: { cookies: [], origins: [] } });

function email(kind: string): string {
  return `e2e-${kind}-${test.info().project.name}-${Date.now()}@example.test`;
}

/** "9,35% E.A. · 0,75% M.V." for a typed rate, computed like the app does. */
function shownRate(rate: string, basis: "ea" | "mv"): string {
  const parsed = parseRateForm({ rate, basis, effectiveFrom: "2026-01-01" });
  if (!parsed.ok) throw new Error(parsed.error);
  const ea = new D(parsed.data.rateEa);
  return format(r.current, {
    ea: formatPercent(ea, "es-CO"),
    mv: formatPercent(eaToMv(ea), "es-CO"),
  });
}

async function openAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("a savings account with interest keeps a rate history", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  await signUpAndOnboard(page, request, email("rates"));

  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill("Cajita e2e");
  await page.getByText(a.types.savings, { exact: true }).click();
  await page.getByLabel(f.balance).fill("2m");
  await page.getByLabel(f.interest.enabled).check();
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await openAccount(page, "Cajita e2e");
  await expect(page.getByText(r.empty)).toBeVisible();

  // First rate, E.A., from a past date.
  await page.getByRole("button", { name: r.addFirst }).click();
  await page.getByLabel(r.rate, { exact: true }).fill("9,35");
  const eaRate = shownRate("9,35", "ea");
  await expect(page.getByText(format(r.preview, { ea: "9,35%", mv: "0,75%" }))).toBeVisible();
  await page.getByLabel(r.effectiveFrom, { exact: true }).fill("2026-11-01");
  await page.getByRole("button", { name: r.save }).click();
  await expect(page.getByText(eaRate, { exact: true })).toBeVisible();

  // A new rate typed as M.V. from today replaces it as the current one.
  await page.getByRole("button", { name: r.add }).click();
  await page.getByLabel(r.rate, { exact: true }).fill("0,8");
  await page.getByText(r.basis.mv, { exact: true }).click();
  await page.getByRole("button", { name: r.save }).click();
  await expect(page.getByText(shownRate("0,8", "mv"), { exact: true })).toBeVisible();
  const history = page.getByRole("region", { name: r.title }).getByRole("listitem");
  await expect(history).toHaveCount(2);

  // Deleting today's rate brings the first one back.
  const todayLabel = format(r.delete, { date: formatRateDate(today, today, "es-CO") });
  await page.getByRole("button", { name: todayLabel }).click();
  await page.getByRole("button", { name: r.deleteConfirm, exact: true }).click();
  await expect(page.getByText(eaRate, { exact: true })).toBeVisible();
  await expect(history).toHaveCount(1);
});

test("a credit card saves its statement and due days", async ({ page, request }) => {
  await signUpAndOnboard(page, request, email("card"));

  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill("Visa e2e");
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.card.statementDay, { exact: true }).fill("30");

  // The due day is required.
  await page.getByRole("button", { name: f.save }).click();
  await expect(page.getByText(f.errors.invalidDueDay)).toBeVisible();

  await page.getByLabel(f.card.dueDay, { exact: true }).fill("15");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("12");
  await page.getByLabel(f.card.last4, { exact: true }).fill("1234");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await openAccount(page, "Visa e2e");
  await expect(page.getByText(format(d.card.days, { statement: 30, due: 15 }))).toBeVisible();
  await expect(page.getByText(format(d.card.last4, { last4: "1234" }), { exact: false })).toBeVisible();
  // Cards always show the rate section: installment purchases accrue interest.
  await expect(page.getByRole("heading", { name: r.title })).toBeVisible();

  await page.getByRole("link", { name: d.edit }).click();
  await expect(page.getByLabel(f.card.statementDay, { exact: true })).toHaveValue("30");
  await expect(page.getByLabel(f.card.dueDay, { exact: true })).toHaveValue("15");
  await expect(page.getByLabel(f.card.defaultInstallments, { exact: true })).toHaveValue("12");
  await expect(page.getByLabel(f.card.last4, { exact: true })).toHaveValue("1234");
});
