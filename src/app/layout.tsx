import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { APP_NAME, DEFAULT_LOCALE } from "@/config/app";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  applicationName: APP_NAME,
  // Installed on the iPhone home screen: open full screen, no Safari UI.
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    // "default" lets iOS color the status bar with theme-color below, so it
    // matches light and dark mode. ("black-translucent" always uses white
    // text, which disappears on the light theme.)
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // Lets the page reach the screen edges; components pad with env(safe-area-inset-*).
  viewportFit: "cover",
  // Background colors from globals.css (--background), per color scheme.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={DEFAULT_LOCALE}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
