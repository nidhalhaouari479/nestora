import type { FeatureKind, Listing, ListingGender, ListingType } from "../domain/listing";

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  s0: "S+0",
  s1: "S+1",
  s2: "S+2",
  s3: "S+3",
  private_room: "Chambre privée",
  private_foyer: "Foyer privé",
  other: "Autre",
};

// Label of a listing's type: the typed type for "Autre".
export function typeLabel(listing: Pick<Listing, "type" | "customType">) {
  return listing.type === "other" ? listing.customType?.trim() || LISTING_TYPE_LABELS.other : LISTING_TYPE_LABELS[listing.type];
}

export const GENDER_LABELS: Record<ListingGender, string> = {
  girls: "Filles uniquement",
  boys: "Garçons uniquement",
  all: "Filles et garçons",
};

export function featuresOf(listing: Listing, kind: FeatureKind) {
  return listing.features.filter((feature) => feature.kind === kind);
}

export function hasFeature(listing: Listing, kind: FeatureKind, code: string) {
  return listing.features.some((feature) => feature.kind === kind && feature.code === code);
}

// Price the student pays: the sale price when one is set.
export function currentPrice(listing: Pick<Listing, "priceTnd" | "salePriceTnd">) {
  return listing.salePriceTnd ?? listing.priceTnd;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function parseIsoDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

// Today's date in Tunis (not UTC: between midnight and 1 am the UTC date is still yesterday).
export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" }).format(new Date());
}

export function isAvailableNow(listing: Listing) {
  return listing.availableFrom <= todayIso();
}

function availableMonth(listing: Listing) {
  return MONTHS[parseIsoDate(listing.availableFrom).getUTCMonth()];
}

export function availabilityLabel(listing: Listing) {
  return isAvailableNow(listing) ? "Disponible maintenant" : `Disponible en ${availableMonth(listing)}`;
}

export function availableFromShort(listing: Listing) {
  return isAvailableNow(listing) ? "Dès maintenant" : `Dès ${availableMonth(listing)}`;
}

export function availableFromLong(listing: Listing) {
  return isAvailableNow(listing) ? "Immédiatement" : `À partir de ${availableMonth(listing)}`;
}

export function occupancyLabel(listing: Listing) {
  if (listing.type === "private_foyer") return `${typeLabel(listing)} · ${listing.availablePlaces} places`;
  return `${typeLabel(listing)} · ${listing.capacity > 1 ? `${listing.capacity} étudiants` : "1 étudiant"}`;
}

export function formatPrice(value: number) {
  return `${value.toLocaleString("fr-FR")} TND`;
}

export function mapsUrl(listing: Listing) {
  return listing.mapsUrl ?? `https://maps.google.com/?q=${encodeURIComponent(`${listing.neighborhood}, ${listing.city}`)}`;
}

// ── Locale-aware helpers (AlmaDwell redesign). Labels are French keys, translated with t() by the caller.

export function availableMonthIndex(listing: Listing) {
  return parseIsoDate(listing.availableFrom).getUTCMonth();
}

// "septembre" / "September" / "سبتمبر".
export function monthName(month: number, intlLocale: string, style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat(intlLocale, { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, month, 1)));
}

// "750" / "1 200" in the student's language (Latin digits in Arabic too).
export function formatAmount(value: number, intlLocale: string) {
  return new Intl.NumberFormat(intlLocale).format(value);
}

// A published listing without any free place is shown as "Indisponible".
export function isUnavailable(listing: Listing) {
  return listing.availablePlaces <= 0;
}

// First photo of the listing (null: the card shows "Photo non disponible").
export function coverPhoto(listing: Listing) {
  return listing.photos[0] ?? null;
}
