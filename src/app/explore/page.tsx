import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { getSelectedUniversityFromCookie, hasChosenUniversity } from "@/features/onboarding/application/selected-university";
import { getHomeListings, type HomeSection } from "@/features/listings/infrastructure/listings-repository";
import type { Listing, ListingType } from "@/features/listings/domain/listing";
import { coverPhoto, isUnavailable } from "@/features/listings/application/listing-format";
import { HomeHeader } from "@/features/listings/presentation/HomeHeader";
import { SearchBar } from "@/features/listings/presentation/SearchBar";
import { StickyDiscoverHeader } from "@/features/listings/presentation/StickyDiscoverHeader";
import { DiscoverChips } from "@/features/listings/presentation/DiscoverChips";
import { ListingCompactCard } from "@/features/listings/presentation/ListingCards";
import { SavedHomesLink } from "@/features/listings/presentation/SavedHomesLink";
import { FavoriteToast } from "@/features/listings/presentation/FavoriteToast";

// "À chacun son chez-soi": one tile per kind of home present in the catalogue.
const CATEGORIES: { type: ListingType; label: string }[] = [
  { type: "private_room", label: "Un espace à soi" },
  { type: "s0", label: "Vivre en studio" },
  { type: "private_foyer", label: "La vie en foyer" },
  { type: "s1", label: "Un S+1 rien qu’à vous" },
];

// "Voir tout" of the highlights managed in the back-office ("Mise en avant sur l'accueil").
const SEE_ALL: Record<string, string> = {
  near_campus: "/search?near=1",
  september: "/search?month=8",
  foyer: "/search?type=private_foyer",
};

const DISCOVER_COUNT = 4;

function SectionHead({ id, title, seeAll, seeAllLabel }: { id: string; title: string; seeAll?: string; seeAllLabel: string }) {
  return (
    <div className="dc-section-head">
      <h2 id={id}>{title}</h2>
      {seeAll && <Link href={seeAll} className="dc-text-action">{seeAllLabel}<ChevronRight className="dc-flip" size={14} aria-hidden="true" /></Link>}
    </div>
  );
}

function Rail({ listings }: { listings: Listing[] }) {
  return (
    <div className="dc-rail">
      {listings.map((listing) => <ListingCompactCard key={listing.id} listing={listing} />)}
    </div>
  );
}

export default async function HomePage() {
  const [t, university, chosen] = await Promise.all([getT(), getSelectedUniversityFromCookie(), hasChosenUniversity()]);
  const home = await getHomeListings(university.id);

  // Available homes first; the backoffice order is kept otherwise.
  const listings = [...home.listings].sort((a, b) => Number(isUnavailable(a)) - Number(isUnavailable(b)));
  const zones = [...new Set(listings.map((listing) => listing.neighborhood).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const discover = listings.slice(0, DISCOVER_COUNT);
  const more = listings.slice(DISCOVER_COUNT);
  const categories = CATEGORIES
    .map((category) => ({ ...category, listing: listings.find((listing) => listing.type === category.type && coverPhoto(listing)) }))
    .filter((category): category is typeof category & { listing: Listing } => Boolean(category.listing))
    .slice(0, 2);
  const highlights = home.sections.filter((section: HomeSection) => section.listings.length > 0);

  return (
    <AppShell>
      <main className="dc-home">
        <StickyDiscoverHeader sentinelId="dc-home-search-sentinel" />
        <HomeHeader universityName={chosen ? university.name : null} zones={zones} />

        <section className="dc-hero" aria-labelledby="dc-hero-title">
          <span className="dc-hero-photo" aria-hidden="true" />
          <div className="dc-hero-copy">
            <span className="dc-hero-kicker">{t("Votre nouveau chapitre")}</span>
            <h1 id="dc-hero-title">{t("Un chez-vous.")}<br />{t("Une nouvelle vie.")}</h1>
          </div>
        </section>
        <SearchBar className="dc-search dc-search-hero" />
        <span id="dc-home-search-sentinel" aria-hidden="true" />
        <DiscoverChips />

        {listings.length === 0 ? (
          <section className="dc-empty" aria-labelledby="dc-empty-title">
            <span className="dc-empty-art" aria-hidden="true" />
            <h2 id="dc-empty-title">{t("Aucun logement correspondant")}</h2>
            <p>{t("Aucun logement n’est encore publié autour de {universite}. Choisissez une autre université ou revenez bientôt.", { universite: university.shortName })}</p>
            <Link href="/onboarding/university" className="dc-action">{t("Choisir mon université")}<ArrowRight className="dc-flip" size={17} aria-hidden="true" /></Link>
          </section>
        ) : (
          <>
            <section className="dc-section" aria-labelledby="dc-discover-title">
              <SectionHead id="dc-discover-title" title={t("À découvrir")} seeAll="/search" seeAllLabel={t("Voir tout")} />
              <Rail listings={discover} />
            </section>

            {categories.length > 0 && (
              <section className="dc-section" aria-labelledby="dc-categories-title">
                <SectionHead id="dc-categories-title" title={t("À chacun son chez-soi")} seeAllLabel="" />
                <div className="dc-collection">
                  {categories.map(({ type, label, listing }) => {
                    const photo = coverPhoto(listing)!;
                    return (
                      <Link key={type} href={`/search?type=${type}`} className="dc-editorial">
                        <span className="dc-editorial-photo" aria-hidden="true" style={{ backgroundImage: `url('${photo.url}')`, backgroundPosition: photo.position }} />
                        <strong>{t(label)}</strong>
                        <small>{t("Découvrir")} ›</small>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {highlights.map((section) => (
              <section key={section.code} className="dc-section" aria-labelledby={`dc-highlight-${section.code}`}>
                <SectionHead id={`dc-highlight-${section.code}`} title={t(section.name)} seeAll={SEE_ALL[section.code]} seeAllLabel={t("Voir tout")} />
                <Rail listings={section.listings} />
              </section>
            ))}

            {more.length > 0 && (
              <section className="dc-section" aria-labelledby="dc-more-title">
                <SectionHead id="dc-more-title" title={t("Encore à explorer")} seeAllLabel="" />
                <Rail listings={more} />
              </section>
            )}
          </>
        )}

        <SavedHomesLink />
      </main>
      <FavoriteToast />
      <BottomNav />
    </AppShell>
  );
}
