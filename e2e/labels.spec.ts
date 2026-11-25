import { expect, test, type Locator, type Page } from "@playwright/test";

import { m } from "./helpers/messages";

const q = m.quickAdd;
const f = m.transactions.form;
const picker = m.labels.picker;
const lf = m.labels.form;

/** A label or note unique to this test and project (light and dark share one user). */
const unique = (prefix: string) =>
  `${prefix} ${test.info().project.name} ${Date.now() % 1_000_000}`;

async function openQuickAdd(page: Page): Promise<Locator> {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  return sheet;
}

/**
 * Records a 12.000 expense in "Mercado" through quick-add, with a note so the
 * test can find its row, and optionally a new label typed in the options panel.
 */
async function quickExpense(page: Page, note: string, newLabel?: string) {
  const sheet = await openQuickAdd(page);
  for (const key of ["1", "2", q.keys.thousands]) {
    await sheet.getByRole("button", { name: key, exact: true }).click();
  }
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();

  await sheet.getByRole("button", { name: q.options, exact: true }).click();
  await sheet.getByLabel(q.note, { exact: true }).fill(note);
  if (newLabel) {
    await sheet.getByRole("textbox", { name: picker.label }).fill(newLabel);
    await sheet.getByRole("button", { name: picker.add, exact: true }).click();
    await expect(
      sheet.getByRole("button", { name: newLabel, exact: true, pressed: true }),
    ).toBeVisible();
  }
  await sheet.getByRole("button", { name: q.back, exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(sheet).toBeHidden();
}

/** The Activity row of the transaction with this note. */
function row(page: Page, note: string): Locator {
  return page.getByRole("link").filter({ hasText: note });
}

/** Creates a label in Settings › Labels and returns to the list. */
async function createLabelInSettings(page: Page, name: string) {
  await page.goto("/settings/labels/new");
  await page.getByLabel(lf.name).fill(name);
  await page.getByRole("button", { name: lf.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/settings/labels");
}

test("a label typed in quick-add shows on the row and filters Activity", async ({ page }) => {
  const label = unique("viaje");
  const tagged = unique("con etiqueta");
  const plain = unique("sin etiqueta");
  await quickExpense(page, tagged, label);
  await quickExpense(page, plain);

  await page.goto("/activity");
  await expect(row(page, tagged)).toContainText(label);
  await expect(row(page, plain)).not.toContainText(label);

  const filter = page.getByRole("navigation", { name: m.transactions.filterByLabel });
  await filter.getByRole("link", { name: label, exact: true }).click();
  await page.waitForURL((url) => url.searchParams.has("label"));
  await expect(filter.getByRole("link", { name: label, exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(row(page, tagged)).toBeVisible();
  await expect(row(page, plain)).toHaveCount(0);

  // Editing from the filtered list comes back to it.
  await row(page, tagged).click();
  await page.getByRole("button", { name: f.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity" && url.searchParams.has("label"));

  await filter.getByRole("link", { name: m.transactions.filterAll, exact: true }).click();
  await expect(row(page, plain)).toBeVisible();
});

test("the edit form adds an existing label and removes it", async ({ page }) => {
  const label = unique("regalo");
  const note = unique("editar etiquetas");
  await createLabelInSettings(page, label);
  await expect(page.getByRole("link", { name: label })).toContainText(m.labels.usesNone);
  await quickExpense(page, note);

  await page.goto("/activity");
  await row(page, note).click();
  await page.getByRole("button", { name: label, exact: true, pressed: false }).click();
  await page.getByRole("button", { name: f.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await expect(row(page, note)).toContainText(label);

  await page.goto("/settings/labels");
  await expect(page.getByRole("link", { name: label })).toContainText(m.labels.usesOne);

  await page.goto("/activity");
  await row(page, note).click();
  await page.getByRole("button", { name: label, exact: true, pressed: true }).click();
  await page.getByRole("button", { name: f.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
  await expect(row(page, note)).not.toContainText(label);
});

test("Settings › Labels renames and deletes a label, keeping its transactions", async ({
  page,
}) => {
  const label = unique("trabajo");
  const renamed = unique("oficina");
  const note = unique("borrar etiqueta");
  await quickExpense(page, note, label);

  // Names are unique ignoring case.
  await page.goto("/settings/labels/new");
  await page.getByLabel(lf.name).fill(label.toUpperCase());
  await page.getByRole("button", { name: lf.save, exact: true }).click();
  await expect(page.getByText(lf.errors.duplicateName)).toBeVisible();

  await page.goto("/settings/labels");
  await page.getByRole("link", { name: label }).click();
  await expect(page.getByRole("heading", { name: lf.editTitle })).toBeVisible();
  await page.getByLabel(lf.name).fill(renamed);
  await page.getByRole("button", { name: lf.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/settings/labels");

  await page.goto("/activity");
  await expect(row(page, note)).toContainText(renamed);

  await page.goto("/settings/labels");
  await page.getByRole("link", { name: renamed }).click();
  await page.getByRole("button", { name: lf.delete, exact: true }).click();
  await expect(page.getByText(lf.deleteWarningOne)).toBeVisible();
  await page.getByRole("button", { name: lf.deleteConfirm, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/settings/labels");
  await expect(page.getByRole("link", { name: renamed })).toHaveCount(0);

  await page.goto("/activity");
  await expect(row(page, note)).toBeVisible();
  await expect(row(page, note)).not.toContainText(renamed);
});
