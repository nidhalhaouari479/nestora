"use client";

import Link from "next/link";
import { Check, WalletCards } from "lucide-react";
import { CASE_LABELS, formatDateTime, type MyCase, type MyPayment } from "../application/my-housing";
import { activeCase, useMyHousing } from "../application/use-my-housing";
import { HousingGate, Notice, Thumb, Timeline, type Step } from "./HousingParts";

const tnd = (amount: number) => `${new Intl.NumberFormat("fr-FR").format(amount)} TND`;

const PAYMENT_STATUS: Record<MyPayment["status"], { label: string; tone: string }> = {
  submitted: { label: "Sous revue", tone: "blue" },
  reconciled: { label: "Vérifié", tone: "teal" },
  rejected: { label: "Refusé", tone: "alert" },
};

// Order of the rental case steps; the case status tells which one is in progress.
const ORDER: MyCase["status"][] = ["open", "payment_review", "contract", "move_in", "closed"];

function caseSteps(item: MyCase, verified: number, submitted: number): Step[] {
  const position = item.status === "cancelled" ? -1 : ORDER.indexOf(item.status);
  const state = (index: number): Step["state"] => (position > index ? "done" : position === index ? "current" : "locked");
  return [
    { title: "Instant Booking envoyé", text: item.is_complete || position > 0 ? "Données et preuve enregistrées" : "Dossier à compléter", state: position === 0 && !item.is_complete ? "current" : "done" },
    {
      title: "Paiement initial",
      text: verified > 0 ? `${tnd(verified)} vérifiés` : submitted > 0 ? `${tnd(submitted)} en vérification` : "Recherche du règlement réel",
      state: position <= 1 ? (position === 1 || item.is_complete ? "current" : "locked") : "done",
    },
    { title: "Contrat", text: position > 2 ? "Contrat finalisé" : position === 2 ? "Préparation du contrat en cours" : "Disponible après validation", state: state(2) },
    { title: "Emménagement", text: position > 3 ? "Emménagement validé" : position === 3 ? "Emménagement en cours" : "Contrat + paiement intégral requis", state: state(3) },
  ];
}

function CaseDetail({ item }: { item: MyCase }) {
  const payments = item.payments ?? [];
  const verified = payments.filter((p) => p.status === "reconciled").reduce((sum, p) => sum + p.amount_tnd, 0);
  const submitted = payments.filter((p) => p.status === "submitted").reduce((sum, p) => sum + p.amount_tnd, 0);
  const latest = payments[payments.length - 1];
  const label = CASE_LABELS[item.status].label;

  return (
    <>
      <div className="mh-case-banner">
        <Thumb photo={item.listing?.photo} title={item.listing?.title ?? "Logement"} />
        <span>
          <small>{item.status === "closed" || item.status === "cancelled" ? "Dossier" : "Dossier actif"} · {item.reference}</small>
          <strong>{item.listing?.title ?? "Mon dossier de location"}</strong>
          <span>{label}{!item.is_complete && item.status === "open" ? " · dossier incomplet" : ""}</span>
        </span>
      </div>

      {latest && (
        verified > 0 && submitted === 0 ? (
          <section className="mh-amount tone-teal">
            <span>
              <small>Montant total vérifié</small>
              <strong>{tnd(verified)}</strong>
              {item.listing?.price_tnd && <small>Loyer mensuel : {tnd(item.listing.price_tnd)}</small>}
            </span>
            <span className="mh-amount-check" aria-hidden="true"><Check size={24} strokeWidth={3} /></span>
          </section>
        ) : (
          <section className="mh-amount tone-blue">
            <span className="mh-amount-icon" aria-hidden="true"><WalletCards size={22} /></span>
            <span>
              <small>Paiement déclaré</small>
              <strong>{tnd(latest.amount_tnd)}</strong>
            </span>
            <em className={`tone-${PAYMENT_STATUS[latest.status].tone}`}>{PAYMENT_STATUS[latest.status].label}</em>
            <small className="mh-amount-foot">Référence : {latest.reference} · envoyée {formatDateTime(latest.submitted_at)}</small>
          </section>
        )
      )}

      {payments.length > 1 && (
        <div className="mh-totals">
          <p><strong>{tnd(verified)}</strong><small>Vérifiés</small></p>
          <p className="tone-blue"><strong>{tnd(submitted)}</strong><small>En vérification</small></p>
        </div>
      )}

      {item.status === "cancelled" ? (
        <Notice tone="sand">Ce dossier a été annulé. Contacte notre équipe si tu as une question.</Notice>
      ) : (
        <>
          <h2 className="mh-section-title">Ton parcours</h2>
          <section className="mh-card"><Timeline steps={caseSteps(item, verified, submitted)} label="Parcours du dossier" /></section>
          <Notice tone="blue">
            {item.status === "open" && !item.is_complete
              ? "Ton dossier est incomplet : notre équipe te contactera pour les éléments manquants."
              : item.status === "closed"
                ? "Ton dossier est terminé. Bienvenue chez toi !"
                : "Aucune action n’est requise pour le moment. Nous te prévenons à chaque étape."}
          </Notice>
        </>
      )}

      {payments.length > 0 && (
        <section aria-labelledby="mh-payments">
          <h2 id="mh-payments" className="mh-section-title">Paiements</h2>
          <ul className="mh-history">
            {payments.map((payment) => (
              <li key={payment.reference} className="mh-history-row">
                <span className="mh-history-icon" aria-hidden="true"><WalletCards size={20} /></span>
                <span className="mh-history-copy">
                  <strong>{tnd(payment.amount_tnd)} · {payment.kind === "initial" ? "Paiement initial" : "Solde"}</strong>
                  <small>{payment.reference} · {formatDateTime(payment.submitted_at)}</small>
                </span>
                <span className={`mh-badge tone-${PAYMENT_STATUS[payment.status].tone}`}>{PAYMENT_STATUS[payment.status].label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function MyCaseView() {
  const { state, retry } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ cases }) => {
        const item = activeCase(cases) ?? cases[0];
        if (!item) {
          return (
            <div className="empty-state">
              <p>Tu n’as pas encore de dossier de location. Il s’ouvre quand tu réserves un logement avec Instant Booking.</p>
              <Link href="/mon-logement/options" className="secondary-button">Voir mes options</Link>
            </div>
          );
        }
        return <CaseDetail item={item} />;
      }}
    </HousingGate>
  );
}
