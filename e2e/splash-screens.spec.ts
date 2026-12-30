import { expect, test } from "@playwright/test";

import { COLOR_SCHEMES, SPLASH_DEVICES, splashMedia } from "@/lib/pwa/splash-screens";

// iOS reads the startup images before anyone signs in: they must be on the
// login page and load without a session (#80).
test.use({ storageState: { cookies: [], origins: [] } });

test("links a light and a dark iOS splash screen for every iPhone size", async ({ page }) => {
  await page.goto("/login");

  const links = page.locator('head link[rel="apple-touch-startup-image"]');
  await expect(links).toHaveCount(SPLASH_DEVICES.length * COLOR_SCHEMES.length);

  const tags = await links.evaluateAll((els) =>
    els.map((el) => ({ href: el.getAttribute("href"), media: el.getAttribute("media") })),
  );
  const media = tags.map((t) => t.media);
  for (const device of SPLASH_DEVICES) {
    for (const scheme of COLOR_SCHEMES) {
      expect(media).toContain(splashMedia(device, scheme));
    }
  }

  for (const { href } of tags) {
    expect(href).toMatch(/^\/splash\/splash-\d+x\d+-(light|dark)\.png$/);
    const response = await page.request.get(href!);
    expect(response.status(), href!).toBe(200);
    expect(response.headers()["content-type"], href!).toBe("image/png");
  }
});
