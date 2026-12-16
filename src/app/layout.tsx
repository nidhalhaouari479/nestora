import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Instrument_Sans, Source_Serif_4 } from "next/font/google";
import { ServiceWorkerRegister } from "@/shared/presentation/components/ServiceWorkerRegister";
import { LocaleProvider } from "@/shared/i18n/client";
import { dirOf } from "@/shared/i18n/locale";
import { getLocale } from "@/shared/i18n/server";
import "./globals.css";
import "./discovery.css";
import "./styles/discover.css";
import "./styles/housing.css";
import "./styles/movein.css";
import "./styles/rent.css";
import "./styles/profile.css";

// AlmaDwell typography: Source Serif 4 (signature: headings, property titles), Instrument Sans (product: text,
// prices, numbers, navigation) and IBM Plex Sans Arabic (Arabic). Variables used in globals.css.
const signature = Source_Serif_4({ subsets: ["latin", "latin-ext"], weight: ["600", "700"], variable: "--font-signature", display: "swap" });
const product = Instrument_Sans({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], variable: "--font-product", display: "swap" });
const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-arabic", display: "swap" });

export const metadata: Metadata = {
  title: "AlmaDwell",
  description: "Ton prochain chapitre commence ici.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AlmaDwell",
  },
};

export const viewport: Viewport = {
  themeColor: "#082f4b",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={dirOf(locale)} className={`${signature.variable} ${product.variable} ${arabic.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#eaece8]"><LocaleProvider locale={locale}>{children}</LocaleProvider><ServiceWorkerRegister /></body>
    </html>
  );
}
