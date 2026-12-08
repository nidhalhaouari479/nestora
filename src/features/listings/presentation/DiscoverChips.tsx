"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, Clock, House, Layers, MapPin, SlidersHorizontal } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import type { ListingType } from "../domain/listing";
import { EMPTY_FILTERS, filterSummary, serializeFilters, type ListingFilters } from "../application/listing-filters";
import { ZoneSheet } from "./ZoneSheet";

type Props = {
  filters?: ListingFilters;
  // Results page: "Zone" chip opening "Où souhaitez-vous vivre ?".
  zones?: string[];
  showZone?: boolean;
};

function toggleType(types: ListingType[], type: ListingType) {
  return types.includes(type) ? types.filter((item) => item !== type) : [...types, type];
}

function href(filters: ListingFilters) {
  const query = serializeFilters(filters);
  return query ? `/search?${query}` : "/search";
}

// Quick chips of the Accueil and of the results (Studio, Chambre privée, …) + the full filter sheet.
export function DiscoverChips({ filters = EMPTY_FILTERS, zones = [], showZone = false }: Props) {
  const t = useT();
  const [zoneOpen, setZoneOpen] = useState(false);
  const filterQuery = serializeFilters(filters);
  const filterCount = filterSummary(filters).length;

  const chips = [
    { key: "s0", label: t("Studio"), icon: House, pressed: filters.types.includes("s0"), to: { ...filters, types: toggleType(filters.types, "s0") } },
    { key: "room", label: t("Chambre privée"), icon: Layers, pressed: filters.types.includes("private_room"), to: { ...filters, types: toggleType(filters.types, "private_room") } },
    { key: "near", label: t("À moins de 15 min"), icon: Clock, pressed: filters.near, to: { ...filters, near: !filters.near } },
    { key: "now", label: t("Disponible maintenant"), icon: CalendarCheck, pressed: filters.now, to: { ...filters, now: !filters.now } },
  ];

  return (
    <>
      <nav className="dc-chips" aria-label={t("Filtres rapides")}>
        {showZone && (
          <button type="button" className="dc-chip" aria-pressed={Boolean(filters.zone)} aria-haspopup="dialog" onClick={() => setZoneOpen(true)}>
            <MapPin size={15} aria-hidden="true" />{filters.zone || t("Zone")}
          </button>
        )}
        {chips.map(({ key, label, icon: Icon, pressed, to }) => (
          <Link key={key} href={href(to)} className="dc-chip" aria-pressed={pressed} role="button">
            <Icon size={15} aria-hidden="true" />{label}
          </Link>
        ))}
        <Link href={filterQuery ? `/explore/filters?${filterQuery}` : "/explore/filters"} className="dc-chip" aria-pressed={filterCount > 0} role="button">
          <SlidersHorizontal size={15} aria-hidden="true" />{t("Filtres")}{filterCount > 0 && <span className="dc-chip-count">{filterCount}</span>}
        </Link>
      </nav>
      {zoneOpen && <ZoneSheet zones={zones} current={filters.zone} baseQuery={filterQuery} onClose={() => setZoneOpen(false)} />}
    </>
  );
}
