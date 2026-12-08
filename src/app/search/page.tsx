import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { getT } from "@/shared/i18n/server";
import { getSelectedUniversityFromCookie } from "@/features/onboarding/application/selected-university";
import { getListingCatalog } from "@/features/listings/infrastructure/listings-repository";
import { activeFilterChips, matchesFilters, parseFilters, serializeFilters } from "@/features/listings/application/listing-filters";
import { isUnavailable } from "@/features/listings/application/listing-format";
import { SearchBar } from "@/features/listings/presentation/SearchBar";
import { DiscoverChips } from "@/features/listings/presentation/DiscoverChips";
import { ListingSignatureCard } from "@/features/listings/presentation/ListingCards";
import { FavoriteToast } from "@/features/listings/presentation/FavoriteToast";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("Votre recherche") };
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const [t, university, params] = await Promise.all([getT(), getSelectedUniversityFromCookie(), searchParams]);
  const filters = parseFilters(params);
  const catalog = await getListingCatalog(university.id);
  const results = catalog.filter((listing) => matchesFilters(listing, filters))
    .sort((a, b) => Number(isUnavailable(a)) - Number(isUnavailable(b)));
  const zones = [...new Set(catalog.map((listing) => listing.neighborhood).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const active = serializeFilters(filters) !== "";
  // Budget, month and comfort filters have no quick chip: they are listed under the count.
  const otherFilters = activeFilterChips({ ...filters, types: [], near: false, now: false });
  const filterQuery = serializeFilters({ ...filters, q: "" });

  return (
    <AppShell>
      <main className="dc-home dc-results">
        <header className="dc-result-top">
          <Link href="/explore" className="dc-back">
            <span className="dc-round"><ArrowLeft className="dc-flip" size={18} aria-hidden="true" /></span>{t("Accueil")}
          </Link>
          <Wordmark className="dc-top-brand" />
        </header>
        <div className="dc-result-head">
          <h1>{active ? t("Votre recherche") : t("Tous les logements")}</h1>
          <p>{active ? t("Retrouvez les logements qui correspondent à vos critères.") : t("Explorez les logements disponibles dans le catalogue.")}</p>
        </div>

        <SearchBar key={filters.q} defaultValue={filters.q} filterQuery={filterQuery} className="dc-search" />
        <DiscoverChips filters={filters} zones={zones} showZone />

        <div className="dc-results-meta">
          <h2 aria-live="polite">{results.length === 1 ? t("1 logement trouvé") : t("{n} logements trouvés", { n: results.length })}</h2>
          {active && <Link href="/search" className="dc-reset-inline">{t("Réinitialiser")}</Link>}
        </div>
        {otherFilters.length > 0 && (
          <ul className="dc-active-filters" aria-label={t("Filtres actifs")}>
            {otherFilters.map((chip) => <li key={chip}>{t(chip)}</li>)}
          </ul>
        )}

        {results.length > 0 ? (
          <div className="dc-featured">
            {results.map((listing) => <ListingSignatureCard key={listing.id} listing={listing} campusName={university.shortName} />)}
          </div>
        ) : (
          <section className="dc-empty" aria-labelledby="dc-empty-title">
            <span className="dc-empty-art" aria-hidden="true" />
            <h2 id="dc-empty-title">{t("Aucun logement correspondant")}</h2>
            <p>{catalog.length === 0
              ? t("Aucun logement n’est encore publié autour de {universite}. Choisissez une autre université ou revenez bientôt.", { universite: university.shortName })
              : t("Essayez une autre zone ou élargissez vos critères.")}</p>
            {catalog.length === 0
              ? <Link href="/onboarding/university" className="dc-action">{t("Choisir mon université")}<ArrowRight className="dc-flip" size={17} aria-hidden="true" /></Link>
              : (
                <>
                  <Link href="/search" className="dc-action">{t("Élargir ma recherche")}<ArrowRight className="dc-flip" size={17} aria-hidden="true" /></Link>
                  <Link href={filterQuery ? `/explore/filters?${filterQuery}` : "/explore/filters"} className="dc-outline-button">{t("Modifier les filtres")}</Link>
                </>
              )}
          </section>
        )}
      </main>
      <FavoriteToast />
      <BottomNav />
    </AppShell>
  );
}
