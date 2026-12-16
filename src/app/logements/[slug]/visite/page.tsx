import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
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
  const back = rescheduleId ? `/mon-logement/visites/${rescheduleId}` : `/logements/${listing.slug}`;

  // Mockup « Demander une visite »: compact top bar, small listing card, sync pill, then the picker.
  return (
    <AppShell>
      <main className="hz-screen hz-plain vr-screen">
        <header className="vr-top">
          <Link className="hz-round" href={back} aria-label={t("Retour")}><ArrowLeft size={19} aria-hidden="true" /></Link>
          <h1 className="vr-top-title">
            {t(rescheduleId ? "Changer la date" : "Demander une visite")}
            <small>{t(rescheduleId ? "Vos nouvelles disponibilités remplacent les précédentes." : "Créneaux libres des 7 prochains jours")}</small>
          </h1>
          <span aria-hidden="true" />
        </header>
        <div className="vr-content">
          <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city} priceTnd={currentPrice(listing)}
            walkMinutes={listing.walkMinutes} verified={listing.verifiedOnsite} photo={listing.photos[0] ?? null} />
          <p className="vr-sync"><i aria-hidden="true" />{t("Disponibilités synchronisées avec le calendrier du propriétaire")}</p>
          <VisitRequestForm listingId={listing.id} slug={listing.slug} clock={clock} available={available} activity={activity} rescheduleId={rescheduleId} />
        </div>
      </main>
    </AppShell>
  );
}
