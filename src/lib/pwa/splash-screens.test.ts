import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  COLOR_SCHEMES,
  iconGlyph,
  SPLASH_COLORS,
  SPLASH_DEVICES,
  SPLASH_ICON_CSS_PX,
  splashFileName,
  splashMedia,
  splashPixelSize,
  splashSvg,
  startupImages,
  type SplashDevice,
} from "./splash-screens";

const iphone17: SplashDevice = { width: 402, height: 874, ratio: 3, models: ["iPhone 17"] };
const glyph = '<g id="glyph"><polyline stroke="#fafafa"/><circle fill="#f5b301"/></g>';

/** Width and height from a PNG's IHDR chunk (bytes 16–23, big-endian). */
function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("splashFileName", () => {
  it("names the file by pixel size and scheme", () => {
    expect(splashFileName(iphone17, "dark")).toBe("splash-1206x2622-dark.png");
    expect(splashFileName(iphone17, "light")).toBe("splash-1206x2622-light.png");
  });
});

describe("splashMedia", () => {
  it("matches the device exactly, in portrait, for the color scheme", () => {
    expect(splashMedia(iphone17, "dark")).toBe(
      "screen and (device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)",
    );
    expect(splashMedia(iphone17, "light")).toMatch(/\(prefers-color-scheme: light\)$/);
  });
});

describe("startupImages", () => {
  const images = startupImages();

  it("has a light and a dark image for every device", () => {
    expect(images).toHaveLength(SPLASH_DEVICES.length * 2);
    for (const device of SPLASH_DEVICES) {
      for (const scheme of COLOR_SCHEMES) {
        expect(images).toContainEqual({
          url: `/splash/${splashFileName(device, scheme)}`,
          media: splashMedia(device, scheme),
        });
      }
    }
  });

  it("never repeats a file or a media query", () => {
    expect(new Set(images.map((i) => i.url)).size).toBe(images.length);
    expect(new Set(images.map((i) => i.media)).size).toBe(images.length);
  });

  // Fails when a device is added (or the list changes) without running `pnpm splash`.
  it("points at committed PNGs of the right pixel size", () => {
    for (const device of SPLASH_DEVICES) {
      for (const scheme of COLOR_SCHEMES) {
        const path = join(process.cwd(), "public", "splash", splashFileName(device, scheme));
        expect(pngSize(path), path).toEqual(splashPixelSize(device));
      }
    }
  });
});

describe("iconGlyph", () => {
  it("takes the glyph group out of the app icon", () => {
    const icon = readFileSync(join(process.cwd(), "public", "icons", "icon.svg"), "utf8");
    const g = iconGlyph(icon);
    expect(g).toMatch(/^<g id="glyph">/);
    expect(g).toMatch(/<\/g>$/);
    expect(g).not.toContain("<rect");
  });

  it("fails loudly when the icon has no glyph group", () => {
    expect(() => iconGlyph("<svg><rect/></svg>")).toThrow(/glyph/);
  });
});

describe("splashSvg", () => {
  it("is the device's pixel size", () => {
    const svg = splashSvg({ glyph, device: iphone17, scheme: "dark" });
    expect(svg).toContain('width="1206" height="2622" viewBox="0 0 1206 2622"');
  });

  it("dark: dark background, white stroke", () => {
    const svg = splashSvg({ glyph, device: iphone17, scheme: "dark" });
    expect(svg).toContain(`<rect width="1206" height="2622" fill="${SPLASH_COLORS.dark.background}"/>`);
    expect(svg).toContain('stroke="#fafafa"');
  });

  it("light: white background, stroke recolored dark, accent kept", () => {
    const svg = splashSvg({ glyph, device: iphone17, scheme: "light" });
    expect(svg).toContain(`fill="${SPLASH_COLORS.light.background}"`);
    expect(svg).toContain(`stroke="${SPLASH_COLORS.light.stroke}"`);
    expect(svg).not.toContain("#fafafa");
    expect(svg).toContain('fill="#f5b301"');
  });

  it("centers the 512-unit icon art at the splash icon size", () => {
    // 160 CSS px × 3 = 480 px; (1206 − 480) / 2 = 363, (2622 − 480) / 2 = 1071; 480 / 512 = 0.9375.
    expect(SPLASH_ICON_CSS_PX).toBe(160);
    const svg = splashSvg({ glyph, device: iphone17, scheme: "dark" });
    expect(svg).toContain('transform="translate(363 1071) scale(0.9375)"');
  });
});
