"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import type { Listing } from "../domain/listing";
import { useFavoriteIds } from "../application/favorites";
import { ListingSignatureCard, RemovedFavoriteCard } from "./ListingCards";

type Props = {
  catalog: Listing[];
  // University id → short name, for the "min à pied du campus" line.
  campusNames: Record<string, string>;
};

// Favoris — homes saved with the heart (most recent first). A saved home that is no longer
// published stays listed as "Indisponible" so the student understands why and can remove it.
export function FavoritesView({ catalog, campusNames }: Props) {
  const t = useT();
  const ids = useFavoriteIds();
  const byId = new Map(catalog.map((listing) => [listing.id, listing]));
  const saved = [...ids].reverse();

  if (saved.length === 0) {
    return (
      <section className="dc-fav-empty" aria-labelledby="dc-fav-empty-title">
        <span className="dc-empty-art large" aria-hidden="true" />
        <h2 id="dc-fav-empty-title">{t("Vos futurs coups de cœur")}</h2>
        <p>{t("Enregistrez les logements qui vous plaisent pour les retrouver ici.")}</p>
        <Link href="/explore" className="dc-action">{t("Découvrir les logements")}<ArrowRight className="dc-flip" size={17} aria-hidden="true" /></Link>
      </section>
    );
  }

  return (
    <>
      <p className="dc-fav-count">{saved.length === 1 ? t("1 logement enregistré") : t("{n} logements enregistrés", { n: saved.length })}</p>
      <div className="dc-featured">
        {saved.map((id) => {
          const listing = byId.get(id);
          return listing
            ? <ListingSignatureCard key={id} listing={listing} campusName={listing.universityId ? campusNames[listing.universityId] : null} />
            : <RemovedFavoriteCard key={id} listingId={id} />;
        })}
      </div>
    </>
  );
}
