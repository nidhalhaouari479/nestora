"use client";

import Link from "next/link";
import { Check, WalletCards } from "lucide-react";
import { CASE_LABELS, caseDisplayStatus, formatDateTime, type MyCase, type MyPayment } from "../application/my-housing";
import { activeCase, useMyHousing } from "../application/use-my-housing";
import { HousingGate, Notice, Thumb, Timeline, type Step } from "./HousingParts";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import type { TFunction } from "@/shared/i18n/translate";

const money = (locale: string) => (amount: number) => `${new Intl.NumberFormat(locale).format(amount)} TND`;

const PAYMENT_STATUS: Record<MyPayment["status"], { label: string; tone: string }> = {
  submitted: { label: "Sous revue", tone: "blue" },
  reconciled: { label: "Vérifié", tone: "teal" },
  rejected: { label: "Refusé", tone: "alert" },
};

// Order of the rental case steps; the case status tells which one is in progress.
const ORDER: MyCase["status"][] = ["open", "payment_review", "contract", "move_in", "closed"];

function caseSteps(item: MyCase, verified: number, submitted: number, t: TFunction, tnd: (n: number) => string): Step[] {
  const position = item.status === "cancelled" ? -1 : ORDER.indexOf(item.status);
  const state = (index: number): Step["state"] => (position > index ? "done" : position === index ? "current" : "locked");
  return [
    { title: t("Instant Booking envoyé"), text: item.is_complete || position > 0 ? t("Données et preuve enregistrées") : t("Dossier à compléter"), state: position === 0 && !item.is_complete ? "current" : "done" },
    {
      title: t("Paiement initial"),
      text: verified > 0 ? t("{amount} vérifiés", { amount: tnd(verified) }) : submitted > 0 ? t("{amount} en vérification", { amount: tnd(submitted) }) : t("Recherche du règlement réel"),
      state: position <= 1 ? (position === 1 || item.is_complete ? "current" : "locked") : "done",
    },
    { title: t("Contrat"), text: position > 2 ? t("Contrat finalisé") : position === 2 ? t("Préparation du contrat en cours") : t("Disponible après validation"), state: state(2) },
    { title: t("Emménagement"), text: position > 3 ? t("Emménagement validé") : position === 3 ? t("Emménagement en cours") : t("Contrat + paiement intégral requis"), state: state(3) },
  ];
}

function CaseDetail({ item }: { item: MyCase }) {
  const t = useT();
  const locale = useIntlLocale();
  const tnd = money(locale);
  const payments = item.payments ?? [];
  const verified = payments.filter((p) => p.status === "reconciled").reduce((sum, p) => sum + p.amount_tnd, 0);
  const submitted = payments.filter((p) => p.status === "submitted").reduce((sum, p) => sum + p.amount_tnd, 0);
  const latest = payments[payments.length - 1];
  const label = t(CASE_LABELS[caseDisplayStatus(item)].label);

  return (
    <>
      <div className="mh-case-banner">
        <Thumb photo={item.listing?.photo} title={item.listing?.title ?? t("Logement")} />
        <span>
          <small>{item.status === "closed" || item.status === "cancelled" ? t("Dossier") : t("Dossier actif")} · {item.reference}</small>
          <strong>{item.listing?.title ?? t("Mon dossier de location")}</strong>
          <span>{label}{!item.is_complete && item.status === "open" ? ` · ${t("dossier incomplet")}` : ""}</span>
        </span>
      </div>

      {latest && (
        verified > 0 && submitted === 0 ? (
          <section className="mh-amount tone-teal">
            <span>
              <small>{t("Montant total vérifié")}</small>
              <strong>{tnd(verified)}</strong>
              {item.listing?.price_tnd && <small>{t("Loyer mensuel : {amount}", { amount: tnd(item.listing.price_tnd) })}</small>}
            </span>
            <span className="mh-amount-check" aria-hidden="true"><Check size={24} strokeWidth={3} /></span>
          </section>
        ) : (
          <section className="mh-amount tone-blue">
            <span className="mh-amount-icon" aria-hidden="true"><WalletCards size={22} /></span>
            <span>
              <small>{t("Paiement déclaré")}</small>
              <strong>{tnd(latest.amount_tnd)}</strong>
            </span>
            <em className={`tone-${PAYMENT_STATUS[latest.status].tone}`}>{t(PAYMENT_STATUS[latest.status].label)}</em>
            <small className="mh-amount-foot">{t("Référence : {ref} · envoyée {date}", { ref: latest.reference, date: formatDateTime(latest.submitted_at, locale) })}</small>
          </section>
        )
      )}

      {payments.length > 1 && (
        <div className="mh-totals">
          <p><strong>{tnd(verified)}</strong><small>{t("Vérifiés")}</small></p>
          <p className="tone-blue"><strong>{tnd(submitted)}</strong><small>{t("En vérification")}</small></p>
        </div>
      )}

      {item.status === "cancelled" ? (
        <Notice tone="sand">{t("Ce dossier a été annulé. Contactez notre équipe si vous avez une question.")}</Notice>
      ) : (
        <>
          <h2 className="mh-section-title">{t("Votre parcours")}</h2>
          <section className="mh-card"><Timeline steps={caseSteps(item, verified, submitted, t, tnd)} label={t("Parcours du dossier")} /></section>
          <Notice tone="blue">
            {item.status === "open" && !item.is_complete
              ? t("Votre dossier est incomplet : notre équipe vous contactera pour les éléments manquants.")
              : item.status === "closed"
                ? t("Votre dossier est terminé. Bienvenue chez vous !")
                : t("Aucune action n’est requise pour le moment. Nous vous prévenons à chaque étape.")}
          </Notice>
        </>
      )}

      {payments.length > 0 && (
        <section aria-labelledby="mh-payments">
          <h2 id="mh-payments" className="mh-section-title">{t("Paiements")}</h2>
          <ul className="mh-history">
            {payments.map((payment) => (
              <li key={payment.reference} className="mh-history-row">
                <span className="mh-history-icon" aria-hidden="true"><WalletCards size={20} /></span>
                <span className="mh-history-copy">
                  <strong>{tnd(payment.amount_tnd)} · {payment.kind === "initial" ? t("Paiement initial") : t("Solde")}</strong>
                  <small>{payment.reference} · {formatDateTime(payment.submitted_at, locale)}</small>
                </span>
                <span className={`mh-badge tone-${PAYMENT_STATUS[payment.status].tone}`}>{t(PAYMENT_STATUS[payment.status].label)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function MyCaseView() {
  const t = useT();
  const { state, retry } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ cases }) => {
        const item = activeCase(cases) ?? cases[0];
        if (!item) {
          return (
            <div className="empty-state">
              <p>{t("Vous n’avez pas encore de dossier de location. Il s’ouvre quand vous réservez un logement avec Instant Booking.")}</p>
              <Link href="/mon-logement/options" className="secondary-button">{t("Voir mes options")}</Link>
            </div>
          );
        }
        return <CaseDetail item={item} />;
      }}
    </HousingGate>
  );
}
