/**
 * iOS splash screens (`apple-touch-startup-image`, #80, SPEC §3.1).
 *
 * iOS only shows a startup image whose media query matches the device exactly,
 * so there is one image per iPhone screen size, in light and dark.
 * `scripts/splash-screens.ts` renders the PNGs from these definitions
 * (`pnpm splash`); `src/app/layout.tsx` links them.
 *
 * No imports on purpose: the generator script runs under plain `node`,
 * which can't resolve the `@/` path alias.
 */

export type ColorScheme = "light" | "dark";

export const COLOR_SCHEMES: readonly ColorScheme[] = ["light", "dark"];

export type SplashDevice = {
  /** Screen size in CSS px, portrait. */
  width: number;
  height: number;
  /** Device pixel ratio. */
  ratio: number;
  models: readonly string[];
};

/**
 * Every iPhone screen size that runs iOS 26 (iPhone 11 / SE 2nd gen and newer).
 * Add a row when Apple ships a new size, then run `pnpm splash`.
 */
export const SPLASH_DEVICES: readonly SplashDevice[] = [
  { width: 440, height: 956, ratio: 3, models: ["iPhone 16 Pro Max", "iPhone 17 Pro Max", "iPhone 18 Pro Max"] },
  { width: 402, height: 874, ratio: 3, models: ["iPhone 16 Pro", "iPhone 17", "iPhone 17 Pro", "iPhone 18 Pro"] },
  { width: 420, height: 912, ratio: 3, models: ["iPhone Air"] },
  {
    width: 430,
    height: 932,
    ratio: 3,
    models: ["iPhone 14 Pro Max", "iPhone 15 Plus", "iPhone 15 Pro Max", "iPhone 16 Plus"],
  },
  {
    width: 393,
    height: 852,
    ratio: 3,
    models: ["iPhone 14 Pro", "iPhone 15", "iPhone 15 Pro", "iPhone 16"],
  },
  {
    width: 428,
    height: 926,
    ratio: 3,
    models: ["iPhone 12 Pro Max", "iPhone 13 Pro Max", "iPhone 14 Plus"],
  },
  {
    width: 390,
    height: 844,
    ratio: 3,
    models: [
      "iPhone 12",
      "iPhone 12 Pro",
      "iPhone 13",
      "iPhone 13 Pro",
      "iPhone 14",
      "iPhone 16e",
      "iPhone 17e",
    ],
  },
  { width: 375, height: 812, ratio: 3, models: ["iPhone 11 Pro", "iPhone 12 mini", "iPhone 13 mini"] },
  { width: 414, height: 896, ratio: 3, models: ["iPhone 11 Pro Max"] },
  { width: 414, height: 896, ratio: 2, models: ["iPhone 11"] },
  { width: 375, height: 667, ratio: 2, models: ["iPhone SE (2nd gen)", "iPhone SE (3rd gen)"] },
];

/** Backgrounds match `themeColor` in layout.tsx (globals.css --background). */
export const SPLASH_COLORS: Record<ColorScheme, { background: string; stroke: string }> = {
  light: { background: "#ffffff", stroke: "#0a0a0a" },
  dark: { background: "#0a0a0a", stroke: "#fafafa" },
};

/** The icon glyph's stroke color in public/icons/icon.svg. */
const ICON_STROKE = /#fafafa/gi;

/** Icon art is drawn on a 512-unit square. */
const ICON_UNITS = 512;

/** Size of that square on the splash, in CSS px. */
export const SPLASH_ICON_CSS_PX = 160;

/** Public folder (and URL path) the PNGs live in. */
export const SPLASH_DIR = "splash";

export function splashPixelSize(device: SplashDevice): { width: number; height: number } {
  return { width: device.width * device.ratio, height: device.height * device.ratio };
}

export function splashFileName(device: SplashDevice, scheme: ColorScheme): string {
  const { width, height } = splashPixelSize(device);
  return `splash-${width}x${height}-${scheme}.png`;
}

export function splashMedia(device: SplashDevice, scheme: ColorScheme): string {
  return [
    "screen",
    `(device-width: ${device.width}px)`,
    `(device-height: ${device.height}px)`,
    `(-webkit-device-pixel-ratio: ${device.ratio})`,
    "(orientation: portrait)",
    `(prefers-color-scheme: ${scheme})`,
  ].join(" and ");
}

/** For `metadata.appleWebApp.startupImage`. */
export function startupImages(): { url: string; media: string }[] {
  return SPLASH_DEVICES.flatMap((device) =>
    COLOR_SCHEMES.map((scheme) => ({
      url: `/${SPLASH_DIR}/${splashFileName(device, scheme)}`,
      media: splashMedia(device, scheme),
    })),
  );
}

/** The `<g id="glyph">…</g>` element of the app icon's SVG (the art without its background). */
export function iconGlyph(iconSvg: string): string {
  const match = /<g id="glyph">[\s\S]*?<\/g>/.exec(iconSvg);
  if (!match) throw new Error('App icon SVG has no <g id="glyph"> group');
  return match[0];
}

/**
 * The splash as SVG: the theme background with the icon glyph centered.
 * `glyph` is the markup of the icon's `<g id="glyph">`, in 512-unit space;
 * its white stroke is recolored so it shows on the light background.
 */
export function splashSvg({
  glyph,
  device,
  scheme,
}: {
  glyph: string;
  device: SplashDevice;
  scheme: ColorScheme;
}): string {
  const { width, height } = splashPixelSize(device);
  const colors = SPLASH_COLORS[scheme];
  const size = SPLASH_ICON_CSS_PX * device.ratio;
  const x = (width - size) / 2;
  const y = (height - size) / 2;
  const scale = size / ICON_UNITS;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="${colors.background}"/>`,
    `<g transform="translate(${x} ${y}) scale(${scale})">${glyph.replace(ICON_STROKE, colors.stroke)}</g>`,
    `</svg>`,
  ].join("\n");
}
