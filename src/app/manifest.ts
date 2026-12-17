import type { MetadataRoute } from "next";
import { APP_BACKGROUND, APP_THEME } from "@/shared/presentation/app-theme";

// Web app manifest (served at /manifest.webmanifest). Installable on Android, and the base used by
// PWABuilder to package the Trusted Web Activity (see docs/ANDROID_TWA.md).
// `id` and `scope` must stay stable: Android uses them to recognise the installed app across updates.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AlmaDwell",
    short_name: "AlmaDwell",
    description: "Logements étudiants vérifiés et parcours guidé jusqu’à l’emménagement.",
    lang: "fr",
    dir: "auto",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    orientation: "portrait",
    // Android builds its launch splash from background_color + icon: same colour as the in-app splash (/).
    background_color: APP_BACKGROUND,
    theme_color: APP_THEME,
    categories: ["lifestyle", "education", "travel"],
    prefer_related_applications: false,
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Logo inside the 80 % safe zone, so launcher masks (circle, squircle…) never crop it.
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press shortcuts on the Android launcher icon.
    shortcuts: [
      { name: "Explorer les logements", short_name: "Explorer", url: "/explore", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Mon logement", short_name: "Logement", url: "/mon-logement", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Notifications", short_name: "Notifications", url: "/notifications", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
