"use client";

import Link from "next/link";
import { ChevronRight, Heart } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { useFavoriteIds } from "../application/favorites";

// Accueil: shortcut to Favoris once the student saved at least one home.
export function SavedHomesLink() {
  const t = useT();
  const count = useFavoriteIds().length;
  if (count === 0) return null;
  return (
    <Link href="/favoris" className="dc-saved">
      <span className="dc-saved-icon"><Heart size={19} aria-hidden="true" /></span>
      <span>
        <strong>{t("Vos coups de cœur")}</strong>
        <small>{count === 1 ? t("1 logement enregistré") : t("{n} logements enregistrés", { n: count })}</small>
      </span>
      <ChevronRight className="dc-flip" size={17} aria-hidden="true" />
    </Link>
  );
}
