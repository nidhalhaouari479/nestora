import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Instrument_Sans, Source_Serif_4 } from "next/font/google";
import { ServiceWorkerRegister } from "@/shared/presentation/components/ServiceWorkerRegister";
import { NetworkStatus } from "@/shared/presentation/components/NetworkStatus";
import { InstallPrompt } from "@/shared/presentation/components/InstallPrompt";
import { PushPrompt } from "@/features/notifications/presentation/PushPrompt";
import { APP_THEME } from "@/shared/presentation/app-theme";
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
  applicationName: "AlmaDwell",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/favicon.ico" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AlmaDwell",
  },
  // Phone numbers and addresses stay plain text: no automatic blue links inside the app's design.
  formatDetection: { telephone: false, address: false, email: false },
  other: { "mobile-web-app-capable": "yes" },
};

// viewport-fit=cover turns on env(safe-area-inset-*) (notch, gesture bar); the keyboard resizes the layout
// so sticky footers stay above it. Zoom stays allowed for accessibility.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: APP_THEME,
  colorScheme: "light",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={dirOf(locale)} className={`${signature.variable} ${product.variable} ${arabic.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#eaece8]">
        <LocaleProvider locale={locale}>
          {children}
          <NetworkStatus />
          <ServiceWorkerRegister />
          <InstallPrompt />
          <PushPrompt />
        </LocaleProvider>
      </body>
    </html>
  );
}
