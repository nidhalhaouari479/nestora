import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BriefcaseBusiness, Clock3, Flag, UserRoundPlus } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { getListingBySlug } from "@/features/listings/infrastructure/listings-repository";
import { currentPrice } from "@/features/listings/application/listing-format";
import { HoldListingCard } from "@/features/holds/presentation/HoldListingCard";
import { HoldActivate } from "@/features/holds/presentation/HoldActivate";
import { HoldInfoButton } from "@/features/holds/presentation/HoldRulesSheet";
import { HoldBackButton } from "@/features/holds/presentation/HoldBackButton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Option 24 h")} · AlmaDwell` };
}

const RULES = [
  { icon: UserRoundPlus, title: "3 étudiants maximum", text: "Jusqu’à trois options peuvent être actives sur le même logement." },
  { icon: Flag, title: "Premier confirmé prioritaire", text: "Le premier étudiant qui confirme obtient la priorité sur le logement." },
];

const AFTER_STEPS = [
  { title: "Le compteur apparaît dans Mon logement", text: "Vous pouvez suivre l’option sans rester sur cette page." },
  { title: "Gardez un œil sur H−3", text: "Le temps restant et l’heure limite de décision restent visibles dans Mes options." },
  { title: "Vous confirmez ou vous libérez", text: "La confirmation suit ensuite le parcours de location prévu par AlmaDwell." },
];

// Rules of the 24 h option before activating it (prototype flow « hold »).
export default async function HoldRulesPage({ params }: PageProps<"/logements/[slug]/option">) {
  const [listing, t] = await Promise.all([getListingBySlug((await params).slug), getT()]);
  if (!listing) notFound();

  return (
    <AppShell>
      <main className="hz-screen hz-plain hz-hold-page">
        <header className="hz-hold-bar">
          <HoldBackButton slug={listing.slug} />
          <p>{t("Option 24 h")}</p>
          <HoldInfoButton />
        </header>

        <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city} priceTnd={currentPrice(listing)}
          walkMinutes={listing.walkMinutes} verified={listing.verifiedOnsite} photo={listing.photos[0] ?? null} />

        <div className="hz-hold-intro">
          <span className="hz-hold-eyebrow">{t("Un temps de réflexion, pas une réservation")}</span>
          <h1>{t("24 heures pour décider, en toute clarté.")}</h1>
          <p>{t("Le logement reste dans votre parcours pendant 24 h, mais il n’est pas bloqué exclusivement pour vous.")}</p>
        </div>

        <section className="hz-decision" aria-label={t("24 h dès l’activation")}>
          <div className="hz-decision-top">
            <div className="hz-clock" role="img" aria-label={t("24 heures, dont les 3 dernières nécessitent une décision")}>
              <span className="hz-clock-copy" aria-hidden="true"><strong>24 h</strong><span>{t("dès l’activation")}</span></span>
            </div>
            <div className="hz-decision-legend">
              <div className="hz-legend-row"><span className="hz-legend-dot" aria-hidden="true" /><p><strong>{t("Les 21 premières heures")}</strong><span>{t("Réfléchissez, confirmez ou libérez quand vous le souhaitez.")}</span></p></div>
              <div className="hz-legend-row"><span className="hz-legend-dot amber" aria-hidden="true" /><p><strong>{t("Les 3 dernières heures")}</strong><span>{t("Une décision est obligatoire avant cette fenêtre.")}</span></p></div>
            </div>
          </div>
          <p className="hz-free-pill"><BriefcaseBusiness size={16} aria-hidden="true" />{t("Gratuit · aucun paiement requis")}</p>
        </section>

        <section className="hz-hold-section" aria-labelledby="hz-know-title">
          <h2 id="hz-know-title" className="hz-hold-section-title">{t("Ce que vous devez savoir")}</h2>
          <article className="hz-essential">
            <small>{t("Le point essentiel")}</small>
            <h3>{t("Cette option n’est pas exclusive.")}</h3>
            <p>{t("D’autres étudiants peuvent encore avancer sur ce logement pendant vos 24 heures.")}</p>
          </article>
          <div className="hz-rules-grid">
            {RULES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="hz-rule-card">
                <span className="hz-rule-icon" aria-hidden="true"><Icon size={19} /></span>
                <h4>{t(title)}</h4>
                <p>{t(text)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="hz-hold-section">
          <article className="hz-hold-warning">
            <div className="hz-hold-warning-head">
              <span className="hz-hold-warning-icon" aria-hidden="true"><Clock3 size={20} /></span>
              <div>
                <h3>{t("À H−3, une décision est nécessaire")}</h3>
                <p>{t("Confirmez ou libérez l’option avant les 3 dernières heures. Si elle expire sans action, vous ne pourrez pas activer une nouvelle option pendant 48 h.")}</p>
              </div>
            </div>
            <div className="hz-hold-timeline" aria-hidden="true"><span /><span /></div>
            <div className="hz-hold-timeline-labels"><span>{t("Activation")}</span><span>H−3</span><span>{t("Expiration")}</span></div>
          </article>
        </section>

        <section className="hz-hold-section">
          <details className="hz-hold-after">
            <summary>{t("Après l’activation, que se passe-t-il ?")}<span aria-hidden="true">＋</span></summary>
            <ol>
              {AFTER_STEPS.map((step, index) => (
                <li key={step.title}><b aria-hidden="true">{index + 1}</b><p><strong>{t(step.title)}</strong><span>{t(step.text)}</span></p></li>
              ))}
            </ol>
          </details>
        </section>

        <div className="hz-hold-section">
          <HoldActivate listingId={listing.id} />
        </div>
      </main>
    </AppShell>
  );
}
