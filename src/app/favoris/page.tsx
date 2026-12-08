import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { getT } from "@/shared/i18n/server";
import { getListingCatalog } from "@/features/listings/infrastructure/listings-repository";
import { getUniversities } from "@/features/onboarding/infrastructure/universities-repository";
import { FavoritesView } from "@/features/listings/presentation/FavoritesView";
import { FavoriteToast } from "@/features/listings/presentation/FavoriteToast";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mes favoris") };
}

// Favoris — favorites are kept on the device (and in Supabase when signed in); the page
// receives the published catalogue and shows the saved ones.
export default async function FavorisPage() {
  const [t, catalog, universities] = await Promise.all([getT(), getListingCatalog(null), getUniversities()]);
  const campusNames = Object.fromEntries(universities.map((university) => [university.id, university.shortName]));
  return (
    <AppShell>
      <main className="dc-fav-page">
        <header className="dc-fav-head">
          <div className="dc-fav-brand"><Wordmark className="dc-top-brand" /></div>
          <h1>{t("Mes favoris")}</h1>
        </header>
        <FavoritesView catalog={catalog} campusNames={campusNames} />
      </main>
      <FavoriteToast />
      <BottomNav />
    </AppShell>
  );
}
