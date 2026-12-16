"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Clock3, Info, Loader2, ReceiptText, Zap } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { HoldListingCard } from "./HoldListingCard";
import { HoldStatusGate } from "./HoldStatusGate";
import { InstantBookingSheet } from "./InstantBookingSheet";
import { useHold } from "./useHold";
import { useRemaining, type HoldDetail } from "../application/holds";
import { useActiveVisit } from "@/features/visits/application/active-visit";
import { useIdentityReady } from "@/features/verification/application/verification";
import { IdentityGate } from "@/features/verification/presentation/IdentityGate";

const DAY_MS = 24 * 3_600_000;

type Choice = "instant" | "visit";

const PATHS: Record<Choice, { icon: ReactNode; title: string; label: string; text: string; facts: string[]; steps: string[] }> = {
  instant: {
    icon: <Zap size={22} />,
    title: "Réserver sans visite",
    label: "Instant Booking",
    text: "Versez le montant de réservation indiqué, ajoutez votre preuve et lancez la vérification de votre dossier.",
    facts: ["Plus rapide", "Paiement requis", "Vérification du dossier"],
    steps: ["Montant de réservation", "Preuve envoyée", "Dossier vérifié"],
  },
  visit: {
    icon: <CalendarDays size={22} />,
    title: "Visiter avant de décider",
    label: "Sans paiement maintenant",
    text: "Choisissez trois préférences disponibles. Le propriétaire confirmera un créneau.",
    facts: ["3 préférences", "Créneaux proposés", "Confirmation propriétaire"],
    steps: ["3 créneaux choisis", "Choix du propriétaire", "Visite confirmée"],
  },
};

// « Votre option reste active »: mini ring + live time left on the option.
function OptionStrip({ hold, offset }: { hold: HoldDetail; offset: number }) {
  const t = useT();
  const remaining = useRemaining(hold.expires_at, offset, 30_000);
  const minutes = Math.max(0, Math.floor(remaining / 60_000));
  const deg = Math.min(360, (remaining / DAY_MS) * 360);
  return (
    <section className="hz-option-strip" aria-label={t("Option 24 h active")}>
      <span className="hz-mini-ring" style={{ background: `conic-gradient(#dcae6a 0 ${deg}deg, rgba(183, 122, 34, .16) ${deg}deg)` }} aria-hidden="true"><Clock3 size={18} /></span>
      <span className="hz-option-strip-copy">
        <strong>{t("Votre option reste active")}</strong>
        <span>{t("Le compteur continue pendant que vous choisissez.")}</span>
      </span>
      <span className="hz-option-strip-time"><strong>{`${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`}</strong><span>{t("restantes")}</span></span>
    </section>
  );
}

function ChoiceCard({ choice, selected, onSelect }: { choice: Choice; selected: boolean; onSelect: () => void }) {
  const t = useT();
  const path = PATHS[choice];
  return (
    <button type="button" role="radio" aria-checked={selected} className={`hz-path-card ${choice}${selected ? " selected" : ""}`} onClick={onSelect}>
      <span className="hz-path-top">
        <span className="hz-path-icon" aria-hidden="true">{path.icon}</span>
        <span>
          <span className="hz-path-title-row"><span className="hz-path-title">{t(path.title)}</span><span className="hz-path-label">{t(path.label)}</span></span>
          <span className="hz-path-desc">{t(path.text)}</span>
        </span>
        <span className="hz-path-radio" aria-hidden="true" />
      </span>
      <span className="hz-path-facts">{path.facts.map((fact) => <span key={fact}>{t(fact)}</span>)}</span>
      <span className="hz-path-detail" aria-hidden={!selected}>
        <span className="hz-path-steps">
          {path.steps.map((step, index) => (
            <span key={step} className="hz-path-step-wrap">
              {index > 0 && <span className="hz-path-arrow" aria-hidden="true">→</span>}
              <span className="hz-path-step"><b>{index + 1}</b><span>{t(step)}</span></span>
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}

// « Confirmer le logement »: Instant Booking or a visit request; processing screen while the booking is saved.
export function ConfirmChoice({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const { state, refresh } = useHold(id);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [sheet, setSheet] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [needIdentity, setNeedIdentity] = useState(false);
  const identity = useIdentityReady();
  const listingId = state.status === "ready" ? state.hold.listing.id : "";
  const visitState = useActiveVisit(listingId);

  if (state.status !== "ready") return <HoldStatusGate state={state} onRetry={refresh} />;
  const { hold, offset } = state;

  if (processing) {
    return (
      <section className="hz-processing" aria-live="polite">
        <Loader2 className="spin-icon" size={34} aria-hidden="true" />
        <h1>{t("Nous enregistrons votre Instant Booking…")}</h1>
        <p>{t("Votre preuve de paiement et les informations du virement sont ajoutées à votre dossier sécurisé.")}</p>
        <p className="hz-warn blue"><ReceiptText size={18} aria-hidden="true" /><span><strong>{t("Dossier transmis pour vérification")}</strong>{t("Le statut apparaîtra dans Mon logement.")}</span></p>
      </section>
    );
  }

  if (hold.status !== "active") {
    return (
      <div className="hz-body">
        <section className="hz-empty">
          <p>{t("Cette option n’est plus active.")}</p>
          <Link href={`/options/${hold.id}`} className="hz-action">{t("Voir mon option")}</Link>
        </section>
      </div>
    );
  }

  const { listing } = hold;
  const visitTaken = visitState === "requested";
  const disabled = !choice
    || (choice === "instant" && identity === "checking")
    || (choice === "visit" && (visitTaken || visitState === "checking"));
  const label = !choice ? "Choisissez une option pour continuer"
    : choice === "instant" ? "Continuer avec Instant Booking"
      : visitTaken ? "Visite déjà demandée" : "Choisir mes 3 disponibilités";

  function select(next: Choice) {
    setChoice(next);
    setNeedIdentity(false);
  }

  function proceed() {
    if (choice === "instant") {
      if (identity === "missing") setNeedIdentity(true);
      else setSheet(true);
    } else if (choice === "visit" && !visitTaken) {
      router.push(`/logements/${listing.slug}/visite`);
    }
  }

  return (
    <>
      <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city}
        priceTnd={listing.sale_price_tnd ?? listing.price_tnd} walkMinutes={listing.walk_minutes}
        verified={listing.verified_onsite} photo={listing.photo} />

      <OptionStrip hold={hold} offset={offset} />

      <div className="hz-path-intro">
        <h1>{t("Comment voulez-vous avancer ?")}</h1>
        <p>{t("Comparez les deux parcours, puis choisissez celui qui correspond à votre niveau de confiance.")}</p>
      </div>

      <div className="hz-path-group" role="radiogroup" aria-label={t("Choix du parcours")}>
        <ChoiceCard choice="instant" selected={choice === "instant"} onSelect={() => select("instant")} />
        <ChoiceCard choice="visit" selected={choice === "visit"} onSelect={() => select("visit")} />
      </div>

      {needIdentity && <div className="hz-path-gate"><IdentityGate action="booking" /></div>}

      <aside className="hz-stay-note"><Info size={20} aria-hidden="true" /><p>{t("Vous pouvez revenir sur ce choix depuis Mon logement tant que l’option reste active.")}</p></aside>

      <div className="hz-hold-sticky hz-path-cta">
        <button type="button" className="hz-action" onClick={proceed} disabled={disabled}>{t(label)}</button>
        <p className="hz-footnote">{t("Aucune action n’est lancée avant votre confirmation.")}</p>
      </div>

      {sheet && (
        <InstantBookingSheet holdId={hold.id} minimum={hold.instant_booking_min} onClose={() => setSheet(false)}
          onDone={() => {
            setSheet(false);
            setProcessing(true);
            window.setTimeout(() => router.replace(`/options/${hold.id}/envoye`), 1200);
          }} />
      )}
    </>
  );
}
