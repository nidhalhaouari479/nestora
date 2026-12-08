import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CircleCheck, Clock3, Layers, UserRound } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { getListingBySlug } from "@/features/listings/infrastructure/listings-repository";
import { currentPrice } from "@/features/listings/application/listing-format";
import { HoldListingCard } from "@/features/holds/presentation/HoldListingCard";
import { HoldActivate } from "@/features/holds/presentation/HoldActivate";
import { HzHeader } from "@/features/housing/presentation/HousingParts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Option 24 h")} · AlmaDwell` };
}

const RULES = [
  { icon: Clock3, title: "24 h dès l’activation", text: "Le compteur démarre dès la confirmation." },
  { icon: UserRound, title: "3 étudiants maximum", text: "Jusqu’à trois étudiants peuvent avoir une option sur ce logement en même temps." },
  { icon: Layers, title: "2 options par étudiant", text: "Vous pouvez garder deux logements en option en même temps, pas plus." },
  { icon: CircleCheck, title: "Priorité au premier", text: "Le premier à confirmer le logement reçoit la priorité." },
];

// Rules of the 24 h option before activating it (prototype flow « hold »).
export default async function HoldRulesPage({ params }: PageProps<"/logements/[slug]/option">) {
  const [listing, t] = await Promise.all([getListingBySlug((await params).slug), getT()]);
  if (!listing) notFound();

  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <HzHeader title="Option 24 h" back={`/logements/${listing.slug}`} crumb="Logement" />
        <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city} priceTnd={currentPrice(listing)}
          walkMinutes={listing.walkMinutes} verified={listing.verifiedOnsite} photo={listing.photos[0] ?? null} />

        <div className="hz-hold-intro">
          <span className="hz-kicker">{t("Un temps de réflexion, pas une réservation")}</span>
          <h1>{t("24 heures pour décider, en toute clarté.")}</h1>
          <p>{t("Le logement reste dans votre parcours pendant 24 h, mais il n’est pas bloqué exclusivement pour vous.")}</p>
        </div>

        <div className="hz-body">
          <section className="hz-card" aria-labelledby="hz-window-title">
            <h2 id="hz-window-title">{t("24 h dès l’activation")}</h2>
            <div className="hz-segments" aria-hidden="true"><span /><span /></div>
            <div className="hz-legend"><span>{t("Activation")}</span><span>H−3</span><span>{t("Expiration")}</span></div>
            <ul className="hz-rule-list">
              <li><span aria-hidden="true"><Clock3 size={17} /></span><p><strong>{t("Les 21 premières heures")}</strong><small>{t("Réfléchissez, confirmez ou libérez quand vous le souhaitez.")}</small></p></li>
              <li><span aria-hidden="true"><Clock3 size={17} /></span><p><strong>{t("Les 3 dernières heures")}</strong><small>{t("Une décision est obligatoire avant cette fenêtre.")}</small></p></li>
            </ul>
          </section>

          <section className="hz-card" aria-labelledby="hz-know-title">
            <h2 id="hz-know-title">{t("Ce que vous devez savoir")}</h2>
            <p><strong>{t("Cette option n’est pas exclusive.")}</strong> {t("D’autres étudiants peuvent encore avancer sur ce logement pendant vos 24 heures.")}</p>
            <ul className="hz-rule-list">
              {RULES.map(({ icon: Icon, title, text }) => (
                <li key={title}><span aria-hidden="true"><Icon size={17} /></span><p><strong>{t(title)}</strong><small>{t(text)}</small></p></li>
              ))}
            </ul>
          </section>

          <p className="hz-warn"><Clock3 size={18} aria-hidden="true" /><span><strong>{t("À H−3, une décision est nécessaire")}</strong>{t("Confirmez ou libérez l’option avant les 3 dernières heures. Si elle expire sans action, vous ne pourrez pas activer une nouvelle option pendant 48 h.")}</span></p>

          <HoldActivate listingId={listing.id} />
        </div>
      </main>
    </AppShell>
  );
}
