import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Camera, Check, IdCard, Info, Map as MapIcon, MapPin } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getLocale, getT } from "@/shared/i18n/server";
import { INTL_LOCALE } from "@/shared/i18n/locale";
import { getListingBySlug } from "@/features/listings/infrastructure/listings-repository";
import { getSelectedUniversityFromCookie } from "@/features/onboarding/application/selected-university";
import {
  GENDER_LABELS, availableMonthIndex, currentPrice, featuresOf, formatAmount, isAvailableNow, isUnavailable, mapsUrl, monthName, typeLabel,
} from "@/features/listings/application/listing-format";
import { FeatureIcon } from "@/features/listings/presentation/FeatureIcon";
import { ListingGallery } from "@/features/listings/presentation/ListingGallery";
import { ListingActionBar } from "@/features/listings/presentation/ListingActionBar";
import { FavoriteToast } from "@/features/listings/presentation/FavoriteToast";
import { PdSectionNav } from "@/features/listings/presentation/PdSectionNav";

export async function generateMetadata({ params }: PageProps<"/logements/[slug]">): Promise<Metadata> {
  const [listing, t] = await Promise.all([getListingBySlug((await params).slug), getT()]);
  return { title: listing ? `${listing.title} · AlmaDwell` : `${t("Logement")} · AlmaDwell` };
}

function PdSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <details className="dc-pd-section" id={`pd-${id}`} open>
      <summary>{title}<span className="dc-pd-chev" aria-hidden="true">⌃</span></summary>
      <div className="dc-pd-section-content">{children}</div>
    </details>
  );
}

export default async function ListingPage({ params }: PageProps<"/logements/[slug]">) {
  const [listing, t, locale, university] = await Promise.all([
    getListingBySlug((await params).slug), getT(), getLocale(), getSelectedUniversityFromCookie(),
  ]);
  if (!listing) notFound();
  const intl = INTL_LOCALE[locale];

  const pending = t("À confirmer");
  const unavailable = isUnavailable(listing);
  const availability = unavailable
    ? t("Indisponible")
    : isAvailableNow(listing) ? t("Disponible") : t("En {mois}", { mois: monthName(availableMonthIndex(listing), intl) });
  const kind = t(typeLabel(listing));
  const capacity = listing.capacity > 1 ? t("{n} étudiants", { n: listing.capacity }) : t("1 étudiant");
  const conditionFeatures = featuresOf(listing, "condition");
  const condition = (code: string) => conditionFeatures.find((feature) => feature.code === code)?.value;

  const costs: [string, string][] = [
    [t("Service AlmaDwell"), listing.serviceIncluded ? t("Inclus") : pending],
    [t("Charges"), condition("charges") ? t(condition("charges")!) : pending],
    [t("Dépôt de garantie"), condition("deposit") ? t(condition("deposit")!) : pending],
  ];

  const trust = [
    { ok: listing.verifiedOnsite, icon: Check, title: t("Visité sur place"), text: t("Inspection enregistrée") },
    { ok: listing.addressVerified, icon: MapPin, title: t("Adresse vérifiée"), text: t("Localisation contrôlée") },
    { ok: listing.photosVerified, icon: Camera, title: t("Photos vérifiées"), text: t("Images du logement") },
    { ok: listing.landlordVerified, icon: IdCard, title: t("Bailleur vérifié"), text: t("Identité ou autorisation") },
  ];

  const nearby = featuresOf(listing, "nearby");
  const amenities = featuresOf(listing, "equipment");
  const campus = university.id === listing.universityId ? university.shortName : null;

  const facts: [string, string][] = [
    [listing.walkMinutes > 0 ? t("{min} min à pied", { min: listing.walkMinutes }) : pending, t("Université")],
    [kind, t("Type")],
    [listing.type === "private_foyer" ? t("{n} places", { n: listing.availablePlaces }) : capacity, t("Capacité")],
    [availability, t("Disponibilité")],
  ];

  const conditions: [string, string][] = [
    ...conditionFeatures.map((feature): [string, string] => [t(feature.name), t(feature.value) || pending]),
    [t("Pour qui"), t(GENDER_LABELS[listing.gender])],
    [t("Disponibilité"), availability],
    [t("Capacité"), capacity],
  ];

  const sections: [string, string][] = [
    ...(nearby.length ? [["nearby", t("À proximité")] as [string, string]] : []),
    ...(amenities.length ? [["amenities", t("Équipements")] as [string, string]] : []),
    ["conditions", t("Conditions")],
  ];

  return (
    <AppShell>
      <main className="dc-pd">
        <ListingGallery listingId={listing.id} title={listing.title} photos={listing.photos} />

        <article className="dc-pd-main">
          <div className="dc-pd-state">
            <span className={`dc-pd-verified${listing.verifiedOnsite ? "" : " pending"}`}>
              {listing.verifiedOnsite ? <Check size={15} aria-hidden="true" /> : <Info size={15} aria-hidden="true" />}
              {listing.verifiedOnsite ? t("Logement vérifié") : t("Vérification en cours")}
            </span>
          </div>
          <p className="dc-pd-kicker">{kind} · {listing.neighborhood}</p>
          <h1 className="dc-pd-title">{listing.title}</h1>
          <div className="dc-pd-location">
            <span><MapPin size={15} aria-hidden="true" />{listing.neighborhood}, {listing.city}</span>
            <a href={mapsUrl(listing)} target="_blank" rel="noreferrer"><MapIcon size={15} aria-hidden="true" />{t("Voir sur la carte")}</a>
          </div>

          <section className="dc-pd-cost" aria-labelledby="dc-pd-cost-label">
            <div className="dc-pd-cost-top">
              <div>
                <p className="dc-pd-cost-label" id="dc-pd-cost-label">{t("Loyer mensuel")}</p>
                <p className="dc-pd-cost-main" dir="ltr">
                  {formatAmount(currentPrice(listing), intl)} <span>TND / {t("mois")}</span>
                </p>
                {listing.salePriceTnd !== null && (
                  <s className="dc-pd-cost-old" aria-label={t("Au lieu de {prix}", { prix: `${formatAmount(listing.priceTnd, intl)} TND` })}>
                    {formatAmount(listing.priceTnd, intl)} TND
                  </s>
                )}
              </div>
              <span className={`dc-pd-availability${unavailable ? " unavailable" : ""}`}>{availability}</span>
            </div>
            <hr />
            <dl className="dc-pd-cost-rows">
              {costs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {university.partner && (
              <p className="dc-pd-partner">
                ★ {t("Faculté partenaire · −{pct} % sur votre loyer pendant {months} mois, une fois votre faculté vérifiée.", {
                  pct: university.partner.discountPct, months: university.partner.discountMonths,
                })}
              </p>
            )}
            <p className="dc-pd-note">{t("Les montants complémentaires sont affichés séparément. Les frais non renseignés restent à confirmer.")}</p>
            <details className="dc-pd-cost-more">
              <summary>
                <span className="when-closed">{t("Afficher le détail du coût +")}</span>
                <span className="when-open">{t("Masquer le détail du coût −")}</span>
              </summary>
              <p className="dc-pd-note">{t("Le prix affiché inclut le service AlmaDwell : vérification, accompagnement et suivi jusqu’à l’emménagement.")}</p>
            </details>
          </section>

          <dl className="dc-pd-facts">
            {facts.map(([value, label]) => <div key={label} className="dc-pd-fact"><dd>{value}</dd><dt>{label}</dt></div>)}
          </dl>

          <section className="dc-pd-trust" aria-labelledby="dc-pd-trust-title">
            <div className="dc-pd-trust-head">
              <h2 id="dc-pd-trust-title">{t("Pourquoi ce logement inspire confiance")}</h2>
              <p className="dc-pd-score">{listing.confidenceScore ?? "—"}<small>/100</small></p>
            </div>
            <p className="dc-pd-trust-copy">{t("Une évaluation fondée sur la vérification, l’état du logement, l’accès au campus, le rapport qualité-prix et l’adéquation à la vie étudiante.")}</p>
            <ul className="dc-pd-trust-list">
              {trust.map(({ ok, icon: Icon, title, text }) => (
                <li key={title} className={ok ? undefined : "pending"}>
                  <span className="dc-pd-trust-icon"><Icon size={14} strokeWidth={2.4} aria-hidden="true" /></span>
                  <span><strong>{title}</strong><small>{ok ? text : pending}</small></span>
                </li>
              ))}
            </ul>
          </section>

          <PdSectionNav label={t("Sections du logement")} sections={sections} />

          {nearby.length > 0 && (
            <PdSection id="nearby" title={t("Ta vie étudiante à proximité")}>
              <ul className="dc-pd-grid">
                {nearby.map((feature) => (
                  <li key={feature.code} className="dc-pd-tile">
                    <strong><FeatureIcon name={feature.icon} size={15} />{t(feature.name)}</strong>
                    <span>{feature.value ? t("{min} min", { min: feature.value }) : pending}{feature.code === "university" && campus ? ` · ${campus}` : ""}</span>
                  </li>
                ))}
              </ul>
            </PdSection>
          )}

          {amenities.length > 0 && (
            <PdSection id="amenities" title={t("Tout ce qu’il faut au quotidien")}>
              <ul className="dc-pd-amenities">
                {amenities.map((feature) => (
                  <li key={feature.code}><FeatureIcon name={feature.icon} size={14} />{t(feature.name)}{feature.value && <small> · {t(feature.value)}</small>}</li>
                ))}
              </ul>
            </PdSection>
          )}

          <PdSection id="conditions" title={t("Conditions et informations utiles")}>
            <dl className="dc-pd-grid">
              {conditions.map(([label, value]) => <div key={label} className="dc-pd-tile"><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </PdSection>

          <section className="dc-pd-about" aria-labelledby="dc-pd-about-title">
            <h2 id="dc-pd-about-title">{t("À propos du logement")}</h2>
            {listing.headline && <p className="dc-pd-about-lead">{listing.headline}</p>}
            <p>{listing.description || listing.title} · {listing.neighborhood}, {listing.city}</p>
          </section>
        </article>

        <ListingActionBar listingId={listing.id} slug={listing.slug} disabled={unavailable} />
      </main>
      <FavoriteToast />
    </AppShell>
  );
}
