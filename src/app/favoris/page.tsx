import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getListingCatalog } from "@/features/listings/infrastructure/listings-repository";
import { FavoritesView } from "@/features/listings/presentation/FavoritesView";

export const metadata: Metadata = { title: "Mes favoris" };

// P52 / P53 — favorites are kept on the device (and in Supabase when signed in); the page
// receives the published catalogue and shows the saved ones.
export default async function FavorisPage() {
  const catalog = await getListingCatalog(null);
  return (
    <AppShell>
      <main className="mh-screen">
        <h1 className="mh-page-title fav-title">Mes favoris</h1>
        <p className="fav-lead">Les lieux où tu t’imagines déjà.</p>
        <FavoritesView catalog={catalog} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
