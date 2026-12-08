"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { HoldStatusGate } from "./HoldStatusGate";
import { useHold } from "./useHold";

const STEPS = [
  { title: "Preuve de paiement", text: "Reçue et enregistrée", state: "done" },
  { title: "Vérification du paiement", text: "En cours par notre équipe", state: "current" },
  { title: "Préparation du contrat", text: "Disponible après validation du paiement", state: "todo" },
] as const;

// Instant Booking received: proof saved, payment under review, contract next.
export function BookingSent({ id }: { id: string }) {
  const t = useT();
  const { state, refresh } = useHold(id);
  if (state.status !== "ready") return <HoldStatusGate state={state} onRetry={refresh} />;
  const { hold } = state;
  const photo = hold.listing.photo;

  return (
    <>
      <div className="hz-sent-hero" style={{ backgroundImage: `url('${photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: photo?.position }}>
        <span className="hz-sent-check" aria-hidden="true"><Check size={30} strokeWidth={3} /></span>
      </div>
      <div className="hz-sent">
        <h1>{t("Instant Booking envoyé")}</h1>
        <p>{t("Votre preuve de paiement a été reçue. Nous vérifions maintenant le virement avant de poursuivre la location.")}</p>
        {hold.case && (
          <p className="hz-ref">
            {t("Dossier {ref}", { ref: hold.case.reference })}{hold.case.payment_reference ? ` · ${t("Paiement {ref}", { ref: hold.case.payment_reference })}` : ""}
          </p>
        )}
        <ol className="hz-steps-list" aria-label={t("Prochaines étapes")}>
          {STEPS.map((step, index) => (
            <li key={step.title} className={step.state} aria-current={step.state === "current" ? "step" : undefined}>
              <span aria-hidden="true">{step.state === "done" ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
              <span><strong>{t(step.title)}</strong><small>{t(step.text)}</small></span>
            </li>
          ))}
        </ol>
        <Link href="/mon-logement" className="hz-action">{t("Ouvrir Mon logement")}</Link>
      </div>
    </>
  );
}
