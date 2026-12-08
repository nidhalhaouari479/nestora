import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { getListingBySlug } from "@/features/listings/infrastructure/listings-repository";
import { currentPrice } from "@/features/listings/application/listing-format";
import { VisitRequestForm } from "@/features/visits/presentation/VisitRequestForm";
import { getVisitClock } from "@/features/visits/infrastructure/visit-clock";
import { getAvailableSlots } from "@/features/visits/infrastructure/visit-availability";
import { getVisitActivity } from "@/features/visits/infrastructure/visit-activity";
import { HoldListingCard } from "@/features/holds/presentation/HoldListingCard";
import { HzHeader } from "@/features/housing/presentation/HousingParts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Demander une visite")} · AlmaDwell` };
}

export default async function VisitRequestPage({ params, searchParams }: PageProps<"/logements/[slug]/visite">) {
  // ?modifier=<visit id>: new dates for an existing request (ownership checked by the database).
  const modifier = (await searchParams).modifier;
  const rescheduleId = typeof modifier === "string" && /^[0-9a-f-]{36}$/i.test(modifier) ? modifier : undefined;
  const [listing, clock, t] = await Promise.all([getListingBySlug((await params).slug), getVisitClock(), getT()]);
  if (!listing) notFound();
  const [available, activity] = await Promise.all([getAvailableSlots(listing.id, clock), getVisitActivity(listing.id)]);

  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <HzHeader title={rescheduleId ? "Changer la date" : "Demander une visite"}
          subtitle={rescheduleId ? "Vos nouvelles disponibilités remplacent les précédentes." : "Seuls les créneaux encore libres des 7 prochains jours sont proposés."}
          back={rescheduleId ? `/mon-logement/visites/${rescheduleId}` : `/logements/${listing.slug}`} crumb={rescheduleId ? "Mes visites" : "Logement"} />
        <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city} priceTnd={currentPrice(listing)}
          walkMinutes={listing.walkMinutes} verified={listing.verifiedOnsite} photo={listing.photos[0] ?? null} />
        <p className="hz-sync"><i aria-hidden="true" />{t("Disponibilités synchronisées avec le calendrier du propriétaire")}</p>
        <div className="hz-body">
          <VisitRequestForm listingId={listing.id} slug={listing.slug} clock={clock} available={available} activity={activity} rescheduleId={rescheduleId} />
        </div>
      </main>
    </AppShell>
  );
}
