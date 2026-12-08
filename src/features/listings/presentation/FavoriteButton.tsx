"use client";

import { Heart } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { useFavorite } from "../application/favorites";

export function FavoriteButton({ listingId, className = "dc-heart", size = 20 }: { listingId: string; className?: string; size?: number }) {
  const t = useT();
  const { isFavorite, toggle } = useFavorite(listingId);
  return (
    <button type="button" className={className} aria-pressed={isFavorite}
      aria-label={isFavorite ? t("Retirer des favoris") : t("Ajouter aux favoris")}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); void toggle(); }}>
      <Heart size={size} fill={isFavorite ? "currentColor" : "none"} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
