import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { siteOrigin } from "./lib/brand";
import { palette } from "./lib/appearance";
import "./globals.css";

const darkPaper = "#191612";
const colors = Object.entries(palette)
  .map(([name, value]) => `--${name}:${value}`)
  .join(";");

const allo = localFont({
  src: "./fonts/allo-variable.woff2",
  weight: "100 900",
  variable: "--allo",
  preload: false,
  display: "swap",
});
const onest = localFont({
  src: "./fonts/onest-latin.woff2",
  weight: "100 900",
  variable: "--onest",
  preload: false,
  display: "swap",
});
const vollkorn = localFont({
  src: "./fonts/vollkorn-latin.woff2",
  weight: "640",
  variable: "--vollkorn",
  adjustFontFallback: "Times New Roman",
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: "Imker Logbuch",
  description: "Durchsichten und Notizen zu deinen Bienenvölkern",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent"
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: darkPaper },
    { media: "(prefers-color-scheme: light)", color: palette.paper },
  ],
  interactiveWidget: "resizes-content",
  viewportFit: "cover"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className={allo.variable + " " + onest.variable + " " + vollkorn.variable}>
      <head>
        <style>{`:where(html){${colors};--dark-paper:${darkPaper}}`}</style>
        <meta name="apple-mobile-web-app-title" content="Imker Logbuch" />
        {/* Capture the one-use browser prompt even before React hydrates. */}
        <script dangerouslySetInnerHTML={{ __html: `
          window.addEventListener("beforeinstallprompt", function(event) {
            event.preventDefault();
            window.imkerPrompt = event;
          });
          window.addEventListener("appinstalled", function() {
            window.imkerInstalled = true;
            delete window.imkerPrompt;
          });
        ` }} />
        <link rel="manifest" href="/manifest.webmanifest" />
      </head>
      <body>{children}</body>
    </html>
  );
}
