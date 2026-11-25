import { expect, test, type Locator, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";

import { m } from "./helpers/messages";
import { E2E_ACCOUNT, E2E_SECOND_ACCOUNT } from "./helpers/paths";

const q = m.quickAdd;
const f = m.transactions.form;

/** COP pesos → the app's display text, e.g. -50000 → "-$ 50.000". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

/** "Billetera e2e → Bolsillo e2e": the title both legs show. */
const TITLE = q.transferDetail
  .replace("{from}", E2E_ACCOUNT)
  .replace("{to}", E2E_SECOND_ACCOUNT);

/** A note unique to this test and project (light and dark share one user). */
const uniqueNote = (label: string) => `${label} ${test.info().project.name} ${Date.now()}`;

async function openQuickAdd(page: Page): Promise<Locator> {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  return sheet;
}

/** Records "amount" from the default account to the second one through quick-add. */
async function quickTransfer(page: Page, keys: string[], note: string): Promise<Locator> {
  const sheet = await openQuickAdd(page);
  await sheet.getByText(q.transfer, { exact: true }).click();
  for (const key of keys) {
    await sheet.getByRole("button", { name: key, exact: true }).click();
  }
  await sheet
    .getByRole("group", { name: q.to })
    .getByRole("button", { name: E2E_SECOND_ACCOUNT, exact: true })
    .click();
  await sheet.getByRole("button", { name: q.options, exact: true }).click();
  await sheet.getByLabel(q.note, { exact: true }).fill(note);
  await sheet.getByRole("button", { name: q.back, exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(sheet).toBeHidden();
  return sheet;
}

/** The two Activity rows of one transfer of `pesos`, found by its note. */
async function legs(page: Page, note: string, pesos: number) {
  await page.goto("/activity");
  const rows = page.getByRole("link").filter({ hasText: note });
  await expect(rows).toHaveCount(2);
  return {
    out: rows.filter({ hasText: cop(-pesos) }),
    into: rows.filter({ hasNotText: cop(-pesos) }),
  };
}

test("quick-add moves money between two accounts and shows both legs", async ({ page }) => {
  const note = uniqueNote("transfer");
  await quickTransfer(page, ["5", "0", q.keys.thousands], note);

  await expect(page.getByText(q.savedTransfer)).toBeVisible();
  await expect(page.getByText(`${cop(50_000)} · ${TITLE}`)).toBeVisible();

  const { out, into } = await legs(page, note, 50_000);
  await expect(out).toContainText(TITLE);
  await expect(out).toContainText(cop(-50_000));
  await expect(out).toContainText(E2E_ACCOUNT);
  await expect(into).toContainText(TITLE);
  await expect(into).toContainText(cop(50_000));
  await expect(into).toContainText(E2E_SECOND_ACCOUNT);
});

test("Undo removes both legs of the transfer", async ({ page }) => {
  const note = uniqueNote("transfer-undo");
  await quickTransfer(page, ["8", q.keys.tripleZero], note);

  await page.getByRole("button", { name: q.undo, exact: true }).click();
  await expect(page.getByText(q.undone)).toBeVisible();

  await page.goto("/activity");
  await expect(page.getByText(note)).toHaveCount(0);
});

test("save waits for the account the money goes to", async ({ page }) => {
  const sheet = await openQuickAdd(page);
  const save = sheet.getByRole("button", { name: q.save, exact: true });

  await sheet.getByText(q.transfer, { exact: true }).click();
  await sheet.getByRole("button", { name: "9", exact: true }).click();
  await sheet.getByRole("button", { name: q.keys.thousands, exact: true }).click();
  await expect(save).toBeDisabled();

  const to = sheet.getByRole("group", { name: q.to });
  // The source account is never offered as a destination.
  await expect(to.getByRole("button", { name: E2E_ACCOUNT, exact: true })).toHaveCount(0);
  await to.getByRole("button", { name: E2E_SECOND_ACCOUNT, exact: true }).click();
  await expect(save).toBeEnabled();
});

test("editing either leg edits the whole transfer, and delete removes both", async ({ page }) => {
  const note = uniqueNote("transfer-edit");
  await quickTransfer(page, ["2", "0", q.keys.thousands], note);

  // Open the incoming leg: the form still shows it as "from" → "to".
  const { into } = await legs(page, note, 20_000);
  await into.click();
  await expect(page.getByRole("heading", { name: f.editTransferTitle })).toBeVisible();
  await expect(page.getByLabel(f.fromAccount).locator("option:checked")).toHaveText(
    new RegExp(E2E_ACCOUNT),
  );
  await expect(page.getByLabel(f.toAccount).locator("option:checked")).toHaveText(
    new RegExp(E2E_SECOND_ACCOUNT),
  );

  await page.getByLabel(f.amount).fill("35k");
  await page.getByRole("button", { name: f.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");

  const edited = await legs(page, note, 35_000);
  await expect(edited.out).toContainText(cop(-35_000));
  await expect(edited.into).toContainText(cop(35_000));

  await edited.out.click();
  await page.getByRole("button", { name: f.deleteTransfer, exact: true }).click();
  await page.getByRole("button", { name: f.deleteConfirm, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await expect(page.getByText(note)).toHaveCount(0);
});
