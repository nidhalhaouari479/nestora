"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Calendar, Check, GraduationCap, House, Info, Layers, Lock, Map as MapIcon, MapPin, Trash2, User } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import type { TFunction } from "@/shared/i18n/translate";
import type { Listing } from "../domain/listing";
import {
  availableMonthIndex, coverPhoto, currentPrice, featuresOf, formatAmount, isAvailableNow, isUnavailable, mapsUrl, monthName, typeLabel,
} from "../application/listing-format";
import { setFavorite } from "../application/favorites";
import { partnerPrice, usePartnerOffer } from "../application/partner-offer";
import { FavoriteButton } from "./FavoriteButton";
import { FeatureIcon } from "./FeatureIcon";

// Availability badge of the AlmaDwell cards: "Disponible", "En septembre" or "Indisponible".
export function useAvailability(listing: Listing) {
  const t = useT();
  const intl = useIntlLocale();
  const unavailable = isUnavailable(listing);
  const label = unavailable
    ? t("Indisponible")
    : isAvailableNow(listing) ? t("Disponible") : t("En {mois}", { mois: monthName(availableMonthIndex(listing), intl) });
  return { unavailable, label };
}

export function capacityLabel(listing: Listing, t: TFunction) {
  return listing.capacity > 1 ? t("{n} étudiants", { n: listing.capacity }) : t("1 étudiant");
}

// Unavailable house: padlock over the photo; the card no longer opens (only the heart stays active).
function LockOverlay() {
  const t = useT();
  return (
    <span className="dc-lock" aria-hidden="true">
      <span className="dc-lock-badge"><Lock size={22} strokeWidth={2.2} /></span>
      <strong>{t("Logement indisponible")}</strong>
    </span>
  );
}

function CardPhoto({ listing, className, locked = false }: { listing: Listing; className: string; locked?: boolean }) {
  const t = useT();
  const photo = coverPhoto(listing);
  const content = photo
    ? <span className="dc-photo-img" style={{ backgroundImage: `url('${photo.url}')`, backgroundPosition: photo.position }} />
    : <span className="dc-photo-fallback"><House size={30} strokeWidth={1.6} aria-hidden="true" />{t("Photo non disponible")}</span>;
  if (locked) return <span className={className} aria-hidden="true">{content}<LockOverlay /></span>;
  return <Link href={`/logements/${listing.slug}`} className={className} tabIndex={-1} aria-hidden="true">{content}</Link>;
}

function CardTitle({ listing, locked }: { listing: Listing; locked: boolean }) {
  return locked ? <>{listing.title}</> : <Link href={`/logements/${listing.slug}`} className="dc-title-link">{listing.title}</Link>;
}

// Verified partner faculty: new rent in gold, base rent struck in black (+ the discount on the signature card).
function PricePill({ listing, className, showTag = false }: { listing: Listing; className: string; showTag?: boolean }) {
  const t = useT();
  const intl = useIntlLocale();
  const partner = partnerPrice(usePartnerOffer(), listing);
  if (partner) {
    const terms = t("−{pct} % · {months} premiers mois", { pct: partner.pct, months: partner.months });
    return (
      <span className={`${className} is-partner`} dir="ltr" title={`${t("Prix faculté partenaire")} · ${terms}`}>
        <span className="dc-price-main"><span className="dc-partner-star" aria-hidden="true">★</span>{formatAmount(partner.price, intl)} <span className="dc-currency">TND</span></span>
        <small>
          <s className="dc-price-base" aria-label={t("Au lieu de {prix}", { prix: `${formatAmount(partner.base, intl)} TND` })}>{formatAmount(partner.base, intl)}</s>
          / {t("mois")}
        </small>
        {showTag && <small className="dc-partner-tag">{terms}</small>}
      </span>
    );
  }
  return (
    <span className={className} dir="ltr">
      <span className="dc-price-main">{formatAmount(currentPrice(listing), intl)} <span className="dc-currency">TND</span></span>
      <small>
        {listing.salePriceTnd !== null && (
          <s aria-label={t("Au lieu de {prix}", { prix: `${formatAmount(listing.priceTnd, intl)} TND` })}>{formatAmount(listing.priceTnd, intl)}</s>
        )}
        / {t("mois")}
      </small>
    </span>
  );
}

// Accueil rails ("À découvrir", "Encore à explorer"): compact card with the price pill.
export function ListingCompactCard({ listing }: { listing: Listing }) {
  const t = useT();
  const availability = useAvailability(listing);
  return (
    <article className={`dc-card dc-compact${availability.unavailable ? " is-unavailable" : ""}`}>
      <div className="dc-photo">
        <CardPhoto listing={listing} className="dc-photo-open" locked={availability.unavailable} />
        {listing.verifiedOnsite && (
          <span className="dc-trust"><span className="dc-check"><Check size={10} strokeWidth={3} aria-hidden="true" /></span>{t("Vérifié")}</span>
        )}
        <FavoriteButton listingId={listing.id} className="dc-heart on-photo" size={19} />
        <span className={`dc-availability${availability.unavailable ? " unavailable" : ""}`}>{availability.label}</span>
      </div>
      <div className="dc-compact-body">
        <h3><CardTitle listing={listing} locked={availability.unavailable} /></h3>
        <p className="dc-loc"><MapPin size={13} aria-hidden="true" />{listing.neighborhood}, {listing.city}</p>
        <PricePill listing={listing} className="dc-price-pill" />
      </div>
    </article>
  );
}

// Signature card (search results, favorites): photo, badges, price, campus, horizontal amenity rail.
export function ListingSignatureCard({ listing, campusName, headingLevel = 2 }: { listing: Listing; campusName?: string | null; headingLevel?: 2 | 3 }) {
  const t = useT();
  const availability = useAvailability(listing);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const equipment = featuresOf(listing, "equipment");
  const amenities = equipment.length
    ? equipment.map((feature) => ({ key: feature.code, icon: <FeatureIcon name={feature.icon} size={15} />, label: t(feature.name) }))
    : [
      { key: "type", icon: <Layers size={15} strokeWidth={1.7} aria-hidden="true" />, label: t(typeLabel(listing)) },
      { key: "capacity", icon: <User size={15} strokeWidth={1.7} aria-hidden="true" />, label: capacityLabel(listing, t) },
    ];

  return (
    <article className={`dc-card dc-signature${availability.unavailable ? " is-unavailable" : ""}`}>
      <div className="dc-photo">
        <CardPhoto listing={listing} className="dc-photo-open" locked={availability.unavailable} />
        <div className="dc-sig-badges">
          {listing.verifiedOnsite && (
            <span className="dc-trust"><span className="dc-check"><Check size={10} strokeWidth={3} aria-hidden="true" /></span>{t("Logement vérifié")}</span>
          )}
          <span className={`dc-availability${availability.unavailable ? " unavailable" : ""}`}>
            <Calendar size={12} aria-hidden="true" />{availability.label}
          </span>
        </div>
        <FavoriteButton listingId={listing.id} className="dc-heart on-photo" size={19} />
      </div>
      <div className="dc-sig-body">
        <div className="dc-sig-info">
          <div className="dc-sig-identity">
            <Heading className="dc-sig-title"><CardTitle listing={listing} locked={availability.unavailable} /></Heading>
            <div className="dc-sig-location">
              <span><MapPin size={12} aria-hidden="true" />{listing.neighborhood}, {listing.city}</span>
              {!availability.unavailable && (
                <a href={mapsUrl(listing)} target="_blank" rel="noreferrer" className="dc-sig-map">
                  <MapIcon size={13} aria-hidden="true" />{t("Voir sur la carte")}
                </a>
              )}
            </div>
          </div>
          <PricePill listing={listing} className="dc-sig-price" showTag />
        </div>
        {listing.walkMinutes > 0 && (
          <p className="dc-sig-campus">
            <GraduationCap size={15} aria-hidden="true" />
            <strong>{t("{min} min à pied du campus", { min: listing.walkMinutes })}{campusName ? ` · ${campusName}` : ""}</strong>
          </p>
        )}
        <AmenityRail items={amenities} />
        {availability.unavailable && (
          <p className="dc-warning"><Info size={17} aria-hidden="true" />{t("Ce logement n’est plus disponible actuellement.")}</p>
        )}
      </div>
    </article>
  );
}

type Amenity = { key: string; icon: ReactNode; label: string };

function AmenityRail({ items }: { items: Amenity[] }) {
  const t = useT();
  const railRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ overflow: boolean; page: number }>({ overflow: false, page: 0 });

  function update() {
    const rail = railRef.current;
    if (!rail) return;
    const max = rail.scrollWidth - rail.clientWidth;
    const page = max > 0 ? Math.min(2, Math.max(0, Math.round((2 * Math.abs(rail.scrollLeft)) / max))) : 0;
    setState((current) => (current.overflow === max > 2 && current.page === page ? current : { overflow: max > 2, page }));
  }

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const observer = new ResizeObserver(() => update());
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);

  if (!items.length) return null;
  return (
    <div className="dc-sig-rail-wrap">
      <div ref={railRef} className="dc-sig-amenities" tabIndex={0} role="region" aria-label={t("Équipements · défilement horizontal")} onScroll={update}>
        {items.map((item) => (
          <span key={item.key} className="dc-sig-amenity">{item.icon}<span>{item.label}</span></span>
        ))}
      </div>
      {state.overflow && (
        <div className="dc-sig-pagination" aria-hidden="true">
          {[0, 1, 2].map((dot) => <i key={dot} className={dot === state.page ? "on" : undefined} />)}
        </div>
      )}
    </div>
  );
}

// A saved listing that is no longer published (rented, withdrawn): it can only be removed.
export function RemovedFavoriteCard({ listingId }: { listingId: string }) {
  const t = useT();
  return (
    <article className="dc-card dc-signature dc-removed is-unavailable">
      <div className="dc-photo">
        <span className="dc-photo-fallback"><House size={30} strokeWidth={1.6} aria-hidden="true" />{t("Photo non disponible")}</span>
        <LockOverlay />
        <div className="dc-sig-badges">
          <span className="dc-availability unavailable"><Calendar size={12} aria-hidden="true" />{t("Indisponible")}</span>
        </div>
      </div>
      <div className="dc-sig-body">
        <h2 className="dc-sig-title">{t("Logement indisponible")}</h2>
        <p className="dc-warning"><Info size={17} aria-hidden="true" />{t("Ce logement n’est plus disponible actuellement.")}</p>
        <button type="button" className="dc-outline-button" onClick={() => void setFavorite(listingId, false)}>
          <Trash2 size={16} aria-hidden="true" />{t("Retirer des favoris")}
        </button>
      </div>
    </article>
  );
}
