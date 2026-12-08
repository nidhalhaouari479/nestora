import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AlmaDwell",
    short_name: "AlmaDwell",
    description: "Logements étudiants vérifiés et parcours guidé jusqu’à l’emménagement.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f5f4",
    theme_color: "#01274d",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
