import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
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

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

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
    <html lang={locale} dir={dirOf(locale)} className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#eaece8]"><LocaleProvider locale={locale}>{children}</LocaleProvider><ServiceWorkerRegister /></body>
    </html>
  );
}
