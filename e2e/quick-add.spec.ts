import { expect, test, type Locator, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";

import { m } from "./helpers/messages";
import { E2E_ACCOUNT } from "./helpers/paths";

const q = m.quickAdd;

/** COP pesos → the app's display text, e.g. -32000 → "-$ 32.000". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

async function openQuickAdd(page: Page): Promise<Locator> {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet).toBeVisible();
  // The pad works at once; chips and save wait for the data.
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  return sheet;
}

/** Taps pad keys. Digits by their text; everything else by its label. */
async function tap(sheet: Locator, keys: string[]) {
  for (const key of keys) {
    await sheet.getByRole("button", { name: key, exact: true }).click();
  }
}

/** Picks a category through "Más" (a new user has no usage ranking yet). */
async function pickCategory(sheet: Locator, name: string) {
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await expect(sheet.getByText(q.allCategories)).toBeVisible();
  await sheet.getByRole("button", { name, exact: true }).click();
  await expect(sheet.getByRole("button", { name, exact: true, pressed: true })).toBeVisible();
}

/** Adds a note through the date/note panel, so the test can find its own row. */
async function addNote(sheet: Locator, note: string) {
  await sheet.getByRole("button", { name: q.options, exact: true }).click();
  await sheet.getByLabel(q.note, { exact: true }).fill(note);
  await sheet.getByRole("button", { name: q.back, exact: true }).click();
}

/** A note unique to this test and project (light and dark share one user). */
const uniqueNote = (label: string) =>
  `${label} ${test.info().project.name} ${Date.now()}`;

test("the calculator shows the result, with the math above it", async ({ page }) => {
  const sheet = await openQuickAdd(page);
  const amount = sheet.getByRole("status", { name: q.amount });

  // 25k + 3500 × 2 = 32.000 (× before +).
  await tap(sheet, ["2", "5", q.keys.thousands, q.keys.plus, "3", "5", "0", "0", q.keys.times, "2"]);
  await expect(amount).toContainText("25k+3500×2");
  await expect(amount).toContainText(cop(-32_000));

  // Income shows the same amount as positive.
  await sheet.getByText(q.income, { exact: true }).click();
  await expect(amount).toContainText(cop(32_000));

  // ⌫ removes one character: 25k+3500×2 → 25k+3500× → previews 28.500.
  await tap(sheet, [q.keys.backspace]);
  await expect(amount).toContainText(cop(28_500));
});

test("amount → category → save, then it shows in Movimientos", async ({ page }) => {
  const note = uniqueNote("save");
  const sheet = await openQuickAdd(page);

  await tap(sheet, ["1", "2", q.keys.thousands]);
  await pickCategory(sheet, "Mercado");
  await expect(sheet.getByRole("button", { name: E2E_ACCOUNT, exact: true })).toBeVisible();
  await addNote(sheet, note);
  await sheet.getByRole("button", { name: q.save, exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
  await expect(page.getByText(`${cop(-12_000)} · Mercado`)).toBeVisible();

  await page.goto("/activity");
  const row = page.getByRole("link").filter({ hasText: note });
  await expect(row).toContainText("Mercado");
  await expect(row).toContainText(cop(-12_000));
});

test("Undo removes the transaction it just saved", async ({ page }) => {
  const note = uniqueNote("undo");
  const sheet = await openQuickAdd(page);

  await tap(sheet, ["7", q.keys.tripleZero]);
  await pickCategory(sheet, "Transporte");
  await addNote(sheet, note);
  await sheet.getByRole("button", { name: q.save, exact: true }).click();

  await page.getByRole("button", { name: q.undo, exact: true }).click();
  await expect(page.getByText(q.undone)).toBeVisible();

  await page.goto("/activity");
  await expect(page.getByText(note)).toHaveCount(0);
});

test("the date/note panel changes the date shown on the button", async ({ page }) => {
  const sheet = await openQuickAdd(page);
  const options = sheet.getByRole("button", { name: q.options, exact: true });

  await options.click();
  await sheet.getByLabel(q.date, { exact: true }).fill("2026-01-15");
  await sheet.getByRole("button", { name: q.back, exact: true }).click();

  await expect(options).toContainText("15/01");
});

test("save stays disabled until there's an amount and a category", async ({ page }) => {
  const sheet = await openQuickAdd(page);
  const save = sheet.getByRole("button", { name: q.save, exact: true });

  await expect(save).toBeDisabled();
  await tap(sheet, ["5", q.keys.thousands]);
  await expect(save).toBeDisabled();
  await pickCategory(sheet, "Salud");
  await expect(save).toBeEnabled();
});
