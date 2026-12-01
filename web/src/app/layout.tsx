import type { Metadata } from "next";
import localFont from "next/font/local";

import { DEFAULT_TITLE } from "@/lib/tenant/theme";

import { Providers } from "./providers";

import "./globals.css";

// IBM Plex (SIL Open Font License), self-hosted so builds do not depend on Google Fonts.
const plexSans = localFont({
  variable: "--font-plex-sans",
  display: "swap",
  src: [
    { path: "./fonts/plex-sans-400.woff2", weight: "400" },
    { path: "./fonts/plex-sans-500.woff2", weight: "500" },
    { path: "./fonts/plex-sans-600.woff2", weight: "600" },
  ],
});
const plexMono = localFont({
  variable: "--font-plex-mono",
  display: "swap",
  src: [
    { path: "./fonts/plex-mono-400.woff2", weight: "400" },
    { path: "./fonts/plex-mono-500.woff2", weight: "500" },
  ],
});

// Product-neutral title: each organization's name is shown inside the app, from its settings.
export const metadata: Metadata = {
  title: DEFAULT_TITLE,
  description: "Consultas, clientes y catálogo para inmobiliarias.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className={`${plexSans.variable} ${plexMono.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
