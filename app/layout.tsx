import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { Footer } from "@/components/site/footer";
import { GroundWatch } from "@/components/site/ground-watch";
import { Nav } from "@/components/site/nav";
import { siteConfig } from "@/lib/site.config";

import "./globals.css";

/** Display headings, the same face the iPhone and web apps use. */
const newsreader = localFont({
  src: "./fonts/Newsreader16pt-Regular.woff2",
  weight: "400",
  variable: "--font-newsreader",
  display: "swap",
});

/** UI, body copy and every figure. */
const instrumentSans = localFont({
  src: [
    { path: "./fonts/InstrumentSans-Regular.woff2", weight: "400" },
    { path: "./fonts/InstrumentSans-Medium.woff2", weight: "500" },
    { path: "./fonts/InstrumentSans-SemiBold.woff2", weight: "600" },
    { path: "./fonts/InstrumentSans-Bold.woff2", weight: "700" },
  ],
  variable: "--font-instrument-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s — ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: [
    "envelope budgeting",
    "budget app",
    "shared budget",
    "couples budgeting",
    "expense tracker",
    "paycheck planner",
    "no bank connection",
  ],
  authors: [{ name: siteConfig.legal.entityShort }],
  openGraph: {
    type: "website",
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  icons: {
    // /favicon.ico (app/favicon.ico) is picked up automatically by Next's file
    // convention and needs no entry here — this array is for the sizes a
    // browser prefers over it when it can parse <link rel="icon"> tags.
    icon: [
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0A6361",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      // Every page opens on green; GroundWatch takes over from there.
      data-ground="dark"
      className={`${newsreader.variable} ${instrumentSans.variable}`}
    >
      <body>
        <SmoothScroll />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-100 focus:rounded-full focus:bg-teal focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-sun"
        >
          Skip to content
        </a>
        <Nav />
        <GroundWatch />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
