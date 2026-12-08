"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Info, Loader2, ReceiptText, Zap } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { HoldListingCard } from "./HoldListingCard";
import { HoldStatusGate } from "./HoldStatusGate";
import { InstantBookingSheet } from "./InstantBookingSheet";
import { useHold } from "./useHold";
import { VisitRequestButton } from "@/features/visits/presentation/VisitRequestButton";
import { useIdentityReady } from "@/features/verification/application/verification";
import { IdentityGate } from "@/features/verification/presentation/IdentityGate";

// « Confirmer le logement »: Instant Booking or a visit request; processing screen while the booking is saved.
export function ConfirmChoice({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const { state, refresh } = useHold(id);
  const [sheet, setSheet] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [needIdentity, setNeedIdentity] = useState(false);
  const identity = useIdentityReady();

  if (state.status !== "ready") return <HoldStatusGate state={state} onRetry={refresh} />;
  const { hold } = state;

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
  return (
    <>
      <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city}
        priceTnd={listing.sale_price_tnd ?? listing.price_tnd} walkMinutes={listing.walk_minutes}
        verified={listing.verified_onsite} photo={listing.photo} />
      <div className="hz-body">
        <p className="hz-warn blue"><Info size={18} aria-hidden="true" /><span>{t("Vous pouvez revenir sur ce choix depuis Mon logement tant que l’option reste active.")}</span></p>
        <div className="hz-hold-intro inline">
          <h1>{t("Choisissez une option pour continuer")}</h1>
          <p>{t("Aucune action n’est lancée avant votre confirmation.")}</p>
        </div>

        <div className="hz-choice">
          <section className="hz-choice-card">
            <span aria-hidden="true"><Zap size={22} /></span>
            <div>
              <strong>{t("Réserver sans visite")}</strong>
              <p>{t("Versez un montant de sécurité, transmettez la preuve et lancez la validation de votre dossier.")}</p>
              <button type="button" className="hz-action" disabled={identity === "checking"}
                onClick={() => (identity === "missing" ? setNeedIdentity(true) : setSheet(true))}>{t("Continuer avec Instant Booking")}</button>
            </div>
          </section>
          {needIdentity && <IdentityGate action="booking" />}

          <section className="hz-choice-card visit">
            <span aria-hidden="true"><CalendarDays size={22} /></span>
            <div>
              <strong>{t("Visiter avant de décider")}</strong>
              <p>{t("Choisissez trois créneaux distincts. Le rendez-vous doit ensuite être confirmé.")}</p>
              <VisitRequestButton listingId={listing.id} slug={listing.slug} label="Choisir mes 3 disponibilités" />
            </div>
          </section>
        </div>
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
