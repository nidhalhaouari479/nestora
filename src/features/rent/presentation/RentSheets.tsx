"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Banknote, Check, Clock3, Info, ShieldCheck } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import {
  addDays, formatAmount, formatDate, formatMonth, markCashReady, rentErrorMessage, requestRentDelay, RentActionError,
  type RentLine, type RentView,
} from "../application/rent";
import { RENT_HOME, RentDelayNote, RentDocRow, RentSheet, rentStatusLabel } from "./RentParts";

function errorCode(cause: unknown) {
  return cause instanceof RentActionError ? cause.code : "error";
}

// Detail of one month (prototype rentDetail).
export function RentDetailSheet({ line, view, onClose }: { line: RentLine; view: RentView; onClose: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const paid = line.state === "paid";
  const copy = paid ? t("Validation administrative enregistrée.")
    : line.state === "checking" ? t("Votre justificatif a été transmis. Le paiement n’est pas encore officiellement confirmé.")
      : line.state === "ready" ? t("Collecte en attente. Aucun paiement confirmé.")
        : line.state === "correction" ? line.correctionNote ?? t("Le justificatif transmis doit être corrigé.")
          : t("Retrouvez les informations de ce mois.");
  const isCurrent = line.key === view.current.key;
  return (
    <RentSheet title={formatMonth(line.month, locale)} onClose={onClose}>
      <div className="rent-detail-sheet">
        <div className={`rent-feedback ${paid ? "" : "wait"}`}>
          <div className="rent-feedback-icon" aria-hidden="true">{paid ? <Check size={28} /> : <Clock3 size={28} />}</div>
          <h2>{rentStatusLabel(line, view.today, t)}</h2>
          <p>{copy}</p>
          <div className="rent-number">{formatAmount(line.rent, locale)} <small>TND</small></div>
        </div>
        <div className="rent-details-pair"><span>{t("Échéance")}</span><strong>{formatDate(line.effectiveDue, locale)}</strong></div>
        <div className="rent-details-pair"><span>{t("Mode de paiement")}</span><strong>{line.method === "bank" ? t("Virement bancaire") : line.method === "cash" ? t("Espèces") : t("Non choisi")}</strong></div>
        {line.paidDate && <div className="rent-details-pair"><span>{t("Date déclarée")}</span><strong>{formatDate(line.paidDate, locale)}</strong></div>}
        {line.submission && <div className="rent-details-pair"><span>{t("Référence")}</span><strong>{line.submission.reference}</strong></div>}
        {line.state === "checking" && (
          <div className="rent-progress" aria-label={t("Suivi du paiement")}>
            <div className="rent-progress-step done"><span><Check size={18} aria-hidden="true" /></span>{t("Justificatif transmis")}</div>
            <div className="rent-progress-step current"><span><Clock3 size={18} aria-hidden="true" /></span>{t("En vérification")}</div>
            <div className="rent-progress-step"><span><ShieldCheck size={18} aria-hidden="true" /></span>{t("Validation")}</div>
          </div>
        )}
        {line.submission?.collector_declared_at && !paid && (
          <div className="rent-note"><strong>{t("Remise déclarée par le collecteur")}</strong>{t("Cette déclaration ne confirme pas le paiement. La validation AlmaDwell reste à venir.")}</div>
        )}
        <RentDelayNote line={line} />
        {line.documents.length > 0 && (
          <>
            <h3 className="rent-sheet-subtitle">{t("Documents")}</h3>
            {line.documents.map((doc) => <RentDocRow key={doc.key} doc={doc} />)}
          </>
        )}
        <div className="rent-sheet-actions">
          {isCurrent && line.state === "correction" && (
            <Link className="rent-btn" href={`${RENT_HOME}/payer?mode=${line.method === "cash" ? "cash-declare" : "bank"}`}>{t("Corriger mon justificatif")}</Link>
          )}
          <button type="button" className="rent-btn outline" onClick={onClose}>{t("Fermer")}</button>
        </div>
      </div>
    </RentSheet>
  );
}

// "Mon loyer est prêt": cash ready for the collector; never confirms a payment.
export function RentReadySheet({ line, view, onClose, onDone }: { line: RentLine; view: RentView; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await markCashReady(view.lease.id, line.month);
      onDone();
    } catch (cause) {
      setError(t(rentErrorMessage(errorCode(cause))));
      setBusy(false);
    }
  }
  return (
    <RentSheet title={t("Mon loyer est prêt")} onClose={onClose}>
      <div className="rent-delay-sheet">
        <span className="rent-icon" aria-hidden="true"><Banknote size={20} /></span>
        <h2>{t("Prêt pour la collecte ?")}</h2>
        <p>{t("Votre déclaration concerne {month} · {amount}. Le bénéficiaire autorisé sera informé.", {
          month: formatMonth(line.month, locale), amount: `${formatAmount(line.amount, locale)} TND`,
        })}</p>
        <div className="rent-notice"><Info size={17} aria-hidden="true" /><span>{t("Cette déclaration ne confirme pas un paiement.")}</span></div>
        <p className="rent-error" role="alert">{error}</p>
        <button type="button" className="rent-btn" onClick={() => void confirm()} disabled={busy}>{t("Confirmer")} <Check size={17} aria-hidden="true" /></button>
      </div>
    </RentSheet>
  );
}

// Delay request (new date within 5 days of the due date) or late payment report.
export function RentDelaySheet({ line, view, onClose, onDone }: { line: RentLine; view: RentView; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const max = addDays(line.due, 5);
  const dates = Array.from({ length: 5 }, (_, index) => addDays(line.due, index + 1)).filter((date) => date >= view.today);
  const canRequest = dates.length > 0;
  const [kind, setKind] = useState<"request" | "report">(canRequest ? "request" : "report");
  const [date, setDate] = useState(dates[0] ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const report = !canRequest || kind === "report";
    if (!reason.trim() || (!report && (!dates.includes(date) || date > max))) {
      setError(t("Indiquez un motif et une date autorisée."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestRentDelay(view.lease.id, line.month, report ? "report" : "request", report ? null : date, reason.trim());
      onDone();
    } catch (cause) {
      setError(t(rentErrorMessage(errorCode(cause))));
      setBusy(false);
    }
  }

  return (
    <RentSheet title={t("Demander un délai")} onClose={onClose}>
      <div className="rent-delay-sheet">
        <h2>{t("Besoin de quelques jours ?")}</h2>
        <p>{t("Informez AlmaDwell de votre situation. La date officielle ne change qu’après accord.")}</p>
        <div className="rent-dates">
          <div className="rent-date-row"><span>{t("Échéance initiale")}</span><strong>{formatDate(line.due, locale)}</strong></div>
          <div className="rent-date-row max"><span>{t("Date maximale")}</span><strong>{formatDate(max, locale)}</strong></div>
        </div>
        <form onSubmit={(event) => void submit(event)} noValidate>
          {canRequest ? (
            <>
              <label htmlFor="rent-delay-type">{t("Type de demande")}</label>
              <select id="rent-delay-type" value={kind} onChange={(event) => setKind(event.target.value as "request" | "report")}>
                <option value="request">{t("Demander un délai")}</option>
                <option value="report">{t("Signaler un retard")}</option>
              </select>
              {kind === "request" && (
                <>
                  <label htmlFor="rent-delay-date">{t("Date souhaitée")}</label>
                  <select id="rent-delay-date" value={date} onChange={(event) => setDate(event.target.value)}>
                    {dates.map((value) => <option key={value} value={value}>{formatDate(value, locale)}</option>)}
                  </select>
                </>
              )}
            </>
          ) : (
            <div className="rent-note">{t("La fenêtre de cinq jours est dépassée. Vous pouvez signaler votre situation sans demander une nouvelle échéance.")}</div>
          )}
          <label htmlFor="rent-delay-reason">{t("Motif")}</label>
          <textarea id="rent-delay-reason" className="rent-textarea" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)}
            placeholder={t("Précisez brièvement votre situation.")} />
          <p className="rent-error" role="alert">{error}</p>
          <button type="submit" className="rent-btn" disabled={busy}>{t("Envoyer ma demande")} <ArrowRight size={17} aria-hidden="true" /></button>
        </form>
        <div className="rent-note"><Info size={14} aria-hidden="true" /> {t("Échéance inchangée jusqu’à validation de votre demande.")}</div>
      </div>
    </RentSheet>
  );
}
