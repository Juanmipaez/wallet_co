import { expect, test, type Page } from "@playwright/test";

import { APP_NAME } from "@/config/app";
import { format } from "@/lib/i18n";

import { m as es, mEn as en } from "./helpers/messages";
import { expectEnglishShell, expectSpanishShell } from "./helpers/shell";
import { signUp, signUpAndOnboard, skipPresetAccounts } from "./helpers/sign-up";

// Throwaway users: switching the shared user's language would break the
// other specs running in parallel.
test.use({ storageState: { cookies: [], origins: [] } });

/** Taps a language tile (the radio itself is visually hidden). */
async function pickLanguage(page: Page, name: string) {
  await page.getByText(name, { exact: true }).click();
  await expect(page.getByRole("radio", { name })).toBeChecked();
}

test.describe("welcome step in an English browser", () => {
  test.use({ locale: "en-US" });

  test("starts in English, switches instantly, and saves the choice", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "light", "runs once, in the light project");

    await signUp(page, request, `e2e-lang-welcome-${Date.now()}@example.test`);

    // The browser's language is the default.
    await expect(
      page.getByRole("heading", { name: format(en.welcome.title, { app: APP_NAME }) }),
    ).toBeVisible();
    await expect(page.getByRole("radio", { name: en.languages.en })).toBeChecked();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // Español: every string switches, without a round trip.
    await pickLanguage(page, es.languages["es-CO"]);
    await expect(
      page.getByRole("heading", { name: format(es.welcome.title, { app: APP_NAME }) }),
    ).toBeVisible();
    await expect(page.getByLabel(es.welcome.nameLabel)).toBeVisible();
    await expect(page.getByRole("button", { name: es.welcome.submit })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "es-CO");

    // Back to English, and the app opens in English.
    await pickLanguage(page, en.languages.en);
    await page.getByLabel(en.welcome.nameLabel).fill("Ada");
    await page.getByRole("button", { name: en.welcome.submit }).click();
    // The first-accounts step (#74) is in the language just picked.
    await skipPresetAccounts(page, en);
    await expect(
      page.getByRole("heading", { name: format(en.home.greeting, { name: "Ada" }) }),
    ).toBeVisible();
    await expectEnglishShell(page);
  });
});

test("Settings switches the whole app's language without signing out", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "light", "runs once, in the light project");

  // An es-CO browser (the projects' default): the welcome step is Spanish.
  await signUpAndOnboard(page, request, `e2e-lang-settings-${Date.now()}@example.test`);

  await page.goto("/settings");
  await expect(page.getByText(es.settings.categoriesHint)).toBeVisible();
  await expect(page.getByRole("radio", { name: es.languages["es-CO"] })).toBeChecked();

  // Marks this document: it must survive the switch (no full reload).
  await page.evaluate(() => {
    (window as unknown as { e2eMarker: boolean }).e2eMarker = true;
  });

  await pickLanguage(page, en.languages.en);
  await expect(page.getByRole("heading", { name: en.nav.settings, exact: true })).toBeVisible();
  await expect(page.getByText(en.settings.categoriesHint)).toBeVisible();
  await expect(page.getByRole("button", { name: en.settings.signOut })).toBeVisible();
  await expectEnglishShell(page);
  expect(await page.evaluate(() => "e2eMarker" in window)).toBe(true);

  // Saved to the profile: still signed in and still English after a reload.
  await page.reload();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText(en.settings.categoriesHint)).toBeVisible();
  await expect(page.getByRole("radio", { name: en.languages.en })).toBeChecked();
  await expectEnglishShell(page);

  // And back to Spanish.
  await pickLanguage(page, es.languages["es-CO"]);
  await expect(page.getByText(es.settings.categoriesHint)).toBeVisible();
  await expectSpanishShell(page);
});
