"use client";

import { useEffect } from "react";
import { Check, FileText, Printer } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { formatAmount, formatDate, formatMonth, type RentView } from "../application/rent";
import { useRent } from "../application/use-rent";
import { RentEmpty, RentGate, RentHead, RentProperty, collectorName } from "./RentParts";

// Confirmation of a validated month, printable / savable as PDF from the browser.
export function RentReceiptView({ month, print }: { month: string | null; print: boolean }) {
  const t = useT();
  const { state, retry } = useRent();
  return (
    <RentGate state={state} retry={retry} title={t("Confirmation de paiement")}>
      {(view) => <RentReceipt view={view} month={month} print={print} />}
    </RentGate>
  );
}

function RentReceipt({ view, month, print }: { view: RentView; month: string | null; print: boolean }) {
  const t = useT();
  const locale = useIntlLocale();
  const line = view.all.find((item) => item.month.slice(0, 7) === month && item.state === "paid") ?? null;

  useEffect(() => {
    if (print && line) window.print();
  }, [print, line]);

  if (!line) {
    return (
      <div className="rent-page">
        <RentHead title={t("Confirmation de paiement")} />
        <RentEmpty icon={<FileText size={22} />} title={t("Aucun justificatif disponible")} text={t("La confirmation apparaît ici une fois le paiement validé.")} />
      </div>
    );
  }

  return (
    <div className="rent-page">
      <RentHead title={t("Confirmation de paiement")} sub={formatMonth(line.month, locale)} />
      <RentProperty lease={view.lease} />
      <section className="rent-receipt">
        <div className="rent-feedback">
          <div className="rent-feedback-icon" aria-hidden="true"><Check size={28} /></div>
          <h2>{t("Paiement confirmé")}</h2>
          <p>{t("Le règlement de ce mois a été validé.")}</p>
          <div className="rent-number">{formatAmount(line.rent, locale)} <small>TND</small></div>
        </div>
        <div className="rent-details-pair"><span>{t("Période")}</span><strong>{formatMonth(line.month, locale)}</strong></div>
        <div className="rent-details-pair"><span>{t("Contrat")}</span><strong>{view.lease.reference}</strong></div>
        <div className="rent-details-pair"><span>{t("Échéance")}</span><strong>{formatDate(line.effectiveDue, locale)}</strong></div>
        {line.paidDate && <div className="rent-details-pair"><span>{t("Date du paiement")}</span><strong>{formatDate(line.paidDate, locale)}</strong></div>}
        <div className="rent-details-pair"><span>{t("Mode de paiement")}</span><strong>{line.method === "bank" ? t("Virement bancaire") : line.method === "cash" ? t("Espèces") : "—"}</strong></div>
        {line.submission && <div className="rent-details-pair"><span>{t("Référence")}</span><strong>{line.submission.reference}</strong></div>}
        <div className="rent-details-pair"><span>{t("Collecte du loyer")}</span><strong>{collectorName(view.lease.collected_by, t)}</strong></div>
        <p className="rent-page-note">{t("Document généré par AlmaDwell à partir de la validation enregistrée.")}</p>
      </section>
      <button type="button" className="rent-btn outline rent-no-print" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />{t("Imprimer ou enregistrer en PDF")}</button>
    </div>
  );
}
