"use client";

import { Check } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { HzPhoto } from "@/features/housing/presentation/HousingParts";

type Props = {
  title: string;
  neighborhood: string;
  city: string;
  priceTnd: number;
  walkMinutes: number;
  verified: boolean;
  photo: { url: string; position?: string } | null;
};

// Listing summary at the top of the option screens (photo, Vérifié, title, area, price · walk).
export function HoldListingCard({ title, neighborhood, city, priceTnd, walkMinutes, verified, photo }: Props) {
  const t = useT();
  const locale = useIntlLocale();
  return (
    <section className="hz-hold-listing" aria-label={t("Logement")}>
      <HzPhoto photo={photo ? { url: photo.url, position: photo.position ?? "center" } : null} />
      <div>
        {verified && <span className="hz-verified"><Check size={11} strokeWidth={3} aria-hidden="true" />{t("Vérifié")}</span>}
        <strong>{title}</strong>
        <small>{[neighborhood, city].filter(Boolean).join(", ")}</small>
        <b>{t("{price} TND / mois · {n} min du campus", { price: new Intl.NumberFormat(locale).format(priceTnd), n: walkMinutes })}</b>
      </div>
    </section>
  );
}
