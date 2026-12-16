import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { siteOrigin } from "./lib/brand";
import { palette } from "./lib/appearance";
import "./globals.css";

const colors = Object.fromEntries(
  Object.entries(palette).map(([name, value]) => ["--" + name, value])
) as React.CSSProperties;

const onest = localFont({
  src: "./fonts/onest-latin.woff2",
  weight: "100 900",
  variable: "--onest",
});
const vollkorn = localFont({
  src: "./fonts/vollkorn-latin.woff2",
  weight: "640",
  variable: "--vollkorn",
  adjustFontFallback: "Times New Roman",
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
  // The journal uses the same paper background in both system appearances.
  colorScheme: "light",
  themeColor: palette.paper,
  interactiveWidget: "resizes-content",
  viewportFit: "cover"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className={onest.variable + " " + vollkorn.variable} style={colors}>
      <head>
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
