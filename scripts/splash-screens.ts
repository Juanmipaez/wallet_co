/**
 * Renders the iOS splash screens (#80) from the app icon into public/splash/.
 * Run with `pnpm splash` after editing public/icons/icon.svg or SPLASH_DEVICES.
 * Needs `rsvg-convert` (librsvg), the same tool the icons are made with
 * (docs/DEVELOPMENT.md › App icon).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import {
  COLOR_SCHEMES,
  iconGlyph,
  SPLASH_DEVICES,
  SPLASH_DIR,
  splashFileName,
  splashPixelSize,
  splashSvg,
} from "../src/lib/pwa/splash-screens.ts";

const root = join(import.meta.dirname, "..");
const outDir = join(root, "public", SPLASH_DIR);
const glyph = iconGlyph(readFileSync(join(root, "public", "icons", "icon.svg"), "utf8"));

// Start clean so sizes dropped from the list don't leave stale PNGs behind.
mkdirSync(outDir, { recursive: true });
for (const file of readdirSync(outDir)) {
  if (file.endsWith(".png")) rmSync(join(outDir, file));
}

for (const device of SPLASH_DEVICES) {
  const { width, height } = splashPixelSize(device);
  for (const scheme of COLOR_SCHEMES) {
    const file = splashFileName(device, scheme);
    execFileSync(
      "rsvg-convert",
      ["-w", String(width), "-h", String(height), "-o", join(outDir, file)],
      { input: splashSvg({ glyph, device, scheme }) },
    );
    console.log(`public/${SPLASH_DIR}/${file}`);
  }
}
