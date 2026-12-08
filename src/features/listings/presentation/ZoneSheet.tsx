"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Check, ChevronRight, GraduationCap, MapPin, X } from "lucide-react";
import { useT } from "@/shared/i18n/client";

type Props = {
  zones: string[];
  current: string;
  // Other active search parameters, kept when a zone is chosen.
  baseQuery?: string;
  onClose: () => void;
};

function zoneHref(baseQuery: string, zone: string) {
  const params = new URLSearchParams(baseQuery);
  if (zone) params.set("zone", zone);
  else params.delete("zone");
  const query = params.toString();
  return query ? `/search?${query}` : "/search";
}

// "Où souhaitez-vous vivre ?" — the areas of the catalogue, plus the way to change university.
export function ZoneSheet({ zones, current, baseQuery = "", onClose }: Props) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const options = [["", t("Toutes les zones")], ...zones.map((zone) => [zone, zone])];

  return (
    <div className="dc-sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dc-sheet" role="dialog" aria-modal="true" aria-labelledby="dc-zone-title">
        <span className="dc-sheet-handle" aria-hidden="true" />
        <header className="dc-sheet-head">
          <h2 id="dc-zone-title">{t("Où souhaitez-vous vivre ?")}</h2>
          <button ref={closeRef} type="button" className="dc-sheet-close" onClick={onClose} aria-label={t("Fermer")}><X size={18} aria-hidden="true" /></button>
        </header>
        <Link href="/onboarding/university" className="dc-outline-button"><GraduationCap size={18} aria-hidden="true" />{t("Choisir mon université")}</Link>
        <p className="dc-sheet-copy">{t("Choisissez une zone du catalogue. Votre établissement reste un contexte, pas une restriction de recherche.")}</p>
        <div className="dc-zone-options">
          {options.map(([zone, label]) => {
            const selected = zone === current;
            return (
              <Link key={zone || "all"} href={zoneHref(baseQuery, zone)} className="dc-zone-option" aria-current={selected ? "true" : undefined} onClick={onClose}>
                <MapPin size={17} aria-hidden="true" /><span>{label}</span>
                {selected ? <Check size={17} aria-hidden="true" /> : <ChevronRight className="dc-flip" size={17} aria-hidden="true" />}
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
