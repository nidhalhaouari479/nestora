"use client";

import Link from "next/link";
import { Heart, Search } from "lucide-react";
import type { Listing } from "../domain/listing";
import { useFavoriteIds } from "../application/favorites";
import { ListingCardLarge } from "./ListingCards";

// P52 / P53 — houses the student saved with the heart button (most recent first).
export function FavoritesView({ catalog }: { catalog: Listing[] }) {
  const ids = useFavoriteIds();
  const byId = new Map(catalog.map((listing) => [listing.id, listing]));
  const listings = [...ids].reverse().flatMap((id) => byId.get(id) ?? []);

  if (listings.length === 0) {
    return (
      <section className="fav-empty" aria-labelledby="fav-empty-title">
        <span className="fav-empty-art" aria-hidden="true"><Heart size={40} strokeWidth={2.2} /></span>
        <h2 id="fav-empty-title">Ton prochain coup de cœur est encore à découvrir.</h2>
        <p>Enregistre les logements qui te ressemblent avec le cœur pour les retrouver ici.</p>
        <Link href="/explore" className="primary-button"><Search size={18} aria-hidden="true" />Explorer les logements</Link>
      </section>
    );
  }

  return (
    <>
      <p className="fav-count">{listings.length} logement{listings.length > 1 ? "s" : ""} enregistré{listings.length > 1 ? "s" : ""}</p>
      <div className="fav-list">
        {listings.map((listing) => <ListingCardLarge key={listing.id} listing={listing} />)}
      </div>
    </>
  );
}
