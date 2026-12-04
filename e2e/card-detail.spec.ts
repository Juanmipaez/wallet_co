import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { addDays } from "@/lib/finance/dates";
import { D } from "@/lib/finance/decimal";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { formatMoney, minor, type Minor } from "@/lib/finance/money";
import { eaToMv, formatPercent } from "@/lib/finance/rates";
import { cycleOf, interestThrough, statementProjection, type CardPurchase } from "@/lib/finance/statement";
import { formatRateDate } from "@/lib/fx/notes";
import { format } from "@/lib/i18n";

import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const f = a.form;
const q = m.quickAdd;
const t = m.transactions;
const r = m.accountDetail.rates;
const c = m.accountDetail.card;

// Its own user: the card's purchases must be exactly the ones below.
test.use({ storageState: { cookies: [], origins: [] } });

const money = (value: Minor) => formatMoney(value, "COP", "es-CO");

async function openAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

/** Quick-add: "<thousands>k" on the pad, Mercado (through "Más"), save. */
async function quickAdd(page: Page, thousands: string) {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  for (const key of [...thousands]) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.keys.thousands, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
}

test("a card's page shows its statements and installment purchases (#40)", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  // The last statement closed three days ago; its due date (day 28 of the next
  // month) is still ahead, so "Último corte" shows.
  const lastStatement = addDays(today, -3);
  const statementDay = Number(lastStatement.slice(8, 10));
  const opened = addDays(lastStatement, -10);
  const bought = addDays(lastStatement, -5);
  await signUpAndOnboard(page, request, `e2e-card-detail-${test.info().project.name}-${Date.now()}@example.test`);

  await page.goto("/accounts/new");
  await page.getByLabel(f.name).fill("Visa detalle e2e");
  await page.getByText(a.types.credit_card, { exact: true }).click();
  await page.getByLabel(f.debt).fill("0");
  await page.getByLabel(f.date).fill(opened);
  await page.getByLabel(f.card.statementDay, { exact: true }).fill(String(statementDay));
  await page.getByLabel(f.card.dueDay, { exact: true }).fill("28");
  await page.getByLabel(f.card.defaultInstallments, { exact: true }).fill("1");
  await page.getByRole("button", { name: f.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await openAccount(page, "Visa detalle e2e");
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

  // 1.200.000 on 12 installments in the last cycle; 50.000 on 1 installment today.
  await quickAdd(page, "1200");
  await page.goto("/activity");
  await page
    .getByRole("link", { name: /Mercado/ })
    .filter({ hasText: money(minor(-120_000_000n)) })
    .filter({ visible: true })
    .click();
  await page.getByLabel(t.form.date, { exact: true }).fill(bought);
  await page.getByLabel(t.form.installments, { exact: true }).selectOption("12");
  await page.getByRole("button", { name: t.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await quickAdd(page, "50");

  // Expected numbers, from the same engine the page uses.
  const settings = parseCardSettings({ statement_day: statementDay, due_day: 28, default_installments: 1 })!;
  const purchases: CardPurchase[] = [
    { date: bought, amount: minor(120_000_000n), installments: 12, rateEa: ea },
    { date: today, amount: minor(5_000_000n), installments: 1, rateEa: ea },
  ];
  const cycle = cycleOf(today, settings);
  expect(cycle.start).toBe(lastStatement);
  const last = statementProjection(purchases, lastStatement, settings);
  const current = statementProjection(purchases, cycle.statement, settings);
  const soFar = interestThrough(purchases, cycle, settings, today);
  // Sanity: the last statement billed the purchase whole; this one bills 01 DE 12 + the 50.000.
  expect(last.pagoTotal).toBe(120_000_000n + last.interest);
  expect(current.pagoMinimo).toBe(10_000_000n + 5_000_000n + current.interest);
  const date = (value: string) => formatRateDate(value, today, "es-CO");

  await openAccount(page, "Visa detalle e2e");

  const lastSection = page.getByRole("region", { name: c.lastStatement.title });
  await expect(lastSection).toContainText(
    format(c.lastStatement.dates, { statement: date(lastStatement), due: date(last.cycle.due) }),
  );
  await expect(lastSection).toContainText(money(last.pagoTotal));
  await expect(lastSection).toContainText(money(last.pagoMinimo));

  const cycleSection = page.getByRole("region", { name: c.cycle.title });
  await expect(cycleSection).toContainText(
    format(c.cycle.dates, { statement: date(cycle.statement), due: date(cycle.due) }),
  );
  for (const [label, value] of [
    [c.cycle.spend, current.facturacion],
    [c.cycle.interestSoFar, soFar],
    [c.cycle.total, current.pagoTotal],
    [c.cycle.minimum, current.pagoMinimo],
  ] as const) {
    await expect(cycleSection.getByRole("term").filter({ hasText: label }).locator("+ dd")).toHaveText(money(value));
  }

  // Only the purchase on installments is listed, at 00 DE 12 with all of it left.
  const installments = page.getByRole("region", { name: c.installments.title });
  await expect(installments.getByRole("listitem")).toHaveCount(1);
  await expect(installments).toContainText(format(c.installments.progress, { billed: "00", count: "12" }));
  await expect(installments).toContainText(
    format(c.installments.remaining, { amount: money(minor(120_000_000n)) }),
  );
});
