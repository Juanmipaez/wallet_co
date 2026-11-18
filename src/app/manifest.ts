import type { MetadataRoute } from "next";

import { APP_NAME, DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

// Matches the dark theme background (globals.css), shown while the app opens.
const BACKGROUND = "#0a0a0a";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: getMessages(DEFAULT_LOCALE).app.description,
    lang: DEFAULT_LOCALE,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: BACKGROUND,
    theme_color: BACKGROUND,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
