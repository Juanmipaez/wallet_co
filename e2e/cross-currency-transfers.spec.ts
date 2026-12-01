import { expect, test } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { D } from "@/lib/finance/decimal";
import { convertMinor } from "@/lib/finance/fx";
import { formatAmountInput, formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { ensureCopRate } from "./helpers/fx";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const q = m.quickAdd;
const f = m.transactions.form;

const PESOS = "Pesos e2e";
const DOLLARS = "Dólares e2e";

// Its own user: adding a USD account would change the shared user's totals.
test.use({ storageState: { cookies: [], origins: [] } });

test("a COP → USD transfer stores each leg in its own currency (#23)", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  const rate = await ensureCopRate(request, today);
  await signUpAndOnboard(page, request, `e2e-xfer-${test.info().project.name}-${Date.now()}@example.test`);
  await createAccount(page, PESOS, "COP", "1.000k");
  await createAccount(page, DOLLARS, "USD", "0");

  // Quick-add: 400.000 COP from Pesos to Dólares.
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  await sheet.getByText(q.transfer, { exact: true }).click();
  await sheet.getByRole("button", { name: new RegExp(`^${q.from} `) }).click();
  await sheet.getByRole("button", { name: `${PESOS} COP`, exact: true }).click();
  for (const key of ["4", "0", "0", q.keys.thousands]) {
    await sheet.getByRole("button", { name: key, exact: true }).click();
  }
  await sheet
    .getByRole("group", { name: q.to })
    .getByRole("button", { name: DOLLARS, exact: true })
    .click();

  // Received is pre-filled from today's rate, so save needs no extra tap.
  const rates = new Map([["COP", { ratePerUsd: new D(rate.rate_per_usd), date: rate.date }]]);
  const suggested = convertMinor(minor(40_000_000n), "COP", "USD", rates);
  if (!suggested) throw new Error("no conversion");
  const received = sheet.getByLabel(q.received, { exact: true });
  await expect(received).toHaveValue(formatAmountInput(suggested.amount, "USD"));

  // The bank credited exactly US$ 100: the rate line follows what's typed.
  await received.fill("100");
  await expect(
    sheet.getByText(format(q.rate, { base: "USD", quote: "COP", rate: "4.000,00" })),
  ).toBeVisible();

  const note = `xfer ${test.info().project.name} ${Date.now()}`;
  await sheet.getByRole("button", { name: q.options, exact: true }).click();
  await sheet.getByLabel(q.note, { exact: true }).fill(note);
  await sheet.getByRole("button", { name: q.back, exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(sheet).toBeHidden();

  // Both legs, each in its own account's currency.
  const usd = (cents: bigint) => formatMoney(minor(cents), "USD", "es-CO");
  await page.goto("/activity");
  const rows = page.getByRole("link").filter({ hasText: note });
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: formatMoney(minor(-40_000_000n), "COP", "es-CO") })).toHaveCount(1);
  const into = rows.filter({ hasText: usd(10_000n) });
  await expect(into).toHaveCount(1);

  // Editing opens the whole transfer: what left and what arrived.
  await into.click();
  await expect(page.getByRole("heading", { name: f.editTransferTitle })).toBeVisible();
  await expect(page.getByLabel(f.amount)).toHaveValue("400.000");
  await expect(page.getByLabel(f.received)).toHaveValue("100,00");

  await page.getByLabel(f.received).fill("105");
  await page.getByRole("button", { name: f.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await expect(rows.filter({ hasText: usd(10_500n) })).toHaveCount(1);

  // Both balances moved by their own leg.
  await page.goto("/accounts");
  await expect(page.getByText(formatMoney(minor(60_000_000n), "COP", "es-CO"), { exact: true })).toBeVisible();
  await expect(page.getByText(usd(10_500n), { exact: true })).toBeVisible();

  // Delete removes both legs.
  await page.goto("/activity");
  await rows.first().click();
  await page.getByRole("button", { name: f.deleteTransfer, exact: true }).click();
  await page.getByRole("button", { name: f.deleteConfirm, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await expect(page.getByText(note)).toHaveCount(0);
});
