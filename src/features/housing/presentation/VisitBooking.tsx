"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Hourglass, House, Info, Landmark, Loader2, ReceiptText, ShieldCheck, WalletCards, X } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { useAppSettings } from "@/shared/application/app-settings";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { bookAfterVisit, bookingDeposit, canBookAfterVisit, isMissingFeature, visitHistoryKind, type MyVisit } from "../application/my-housing";
import { money, shortDay } from "../application/visit-format";
import { useMyHousing } from "../application/use-my-housing";
import { HousingGate, HzHeader, HzLocation, HzPhoto } from "./HousingParts";
import { VisitNotFound } from "./VisitTracking";
import { visitDisplayTime } from "./MyVisits";

const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const PROOF_MAX = 10 * 1024 * 1024;

function PayProperty({ visit }: { visit: MyVisit }) {
  return (
    <div className="hz-pay-property">
      <HzPhoto photo={visit.listing.photo} className="hz-pay-photo" />
      <div><h3>{visit.listing.title}</h3><HzLocation neighborhood={visit.listing.neighborhood} city={visit.listing.city} /></div>
    </div>
  );
}

// Reservation payment form: payer name, paid amount (≥ 30 % of the rent), transfer receipt, name check.
function PaymentSheet({ visit, deposit, onClose }: { visit: MyVisit; deposit: number; onClose: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const settings = useAppSettings();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [match, setMatch] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pick(chosen: File | undefined) {
    if (!chosen) return;
    if (!PROOF_TYPES.includes(chosen.type) || chosen.size <= 0 || chosen.size > PROOF_MAX) {
      setErrors((current) => ({ ...current, proof: t("Choisissez une image JPG, PNG, WebP ou un PDF de 10 Mo maximum.") }));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFile(chosen);
    setErrors((current) => ({ ...current, proof: "" }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const value = Number(amount.replace(",", "."));
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = t("Indiquez le nom complet du payeur.");
    if (!amount || !Number.isFinite(value) || value < deposit) next.amount = t("Le montant requis est de {amount}.", { amount: money(deposit, locale) });
    if (!file) next.proof = t("Ajoutez un justificatif de paiement.");
    if (!match) next.match = t("Confirmez la correspondance du nom.");
    setErrors(next);
    setFailure(null);
    const first = Object.keys(next)[0];
    if (first) {
      document.getElementById(first === "proof" ? "hz-proof-choose" : `hz-pay-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await bookAfterVisit(visit.id, name.trim(), Math.round(value * 1000) / 1000, file!);
      router.push(`/mon-logement/visites/${visit.id}/paiement?envoye=1`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setFailure(isMissingFeature(cause) ? t("La réservation en ligne sera bientôt disponible. Contactez notre équipe.")
        : message === "identity_required" ? t("Vérifiez votre identité (carte d’identité ou passeport) depuis votre profil avant de réserver.")
          : message === "upload" ? t("Impossible d’envoyer le justificatif. Réessayez.")
            : message ? t(message) : t("Impossible d’envoyer votre demande. Réessayez."));
      setBusy(false);
    }
  }

  return (
    <Dialog title={t("Paiement de réservation")} variant="sheet" onClose={busy ? () => undefined : onClose}>
      <button type="button" className="sheet-close" onClick={onClose} disabled={busy} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      <div className="hz-pay">
        <div className="hz-pay-intro">
          <span className="hz-pay-tag"><Check size={13} aria-hidden="true" />{t("Visite effectuée")}</span>
          <h3>{t("Finaliser votre demande")}</h3>
          <p>{t("Retrouvez les modalités de virement et transmettez votre justificatif.")}</p>
        </div>
        <PayProperty visit={visit} />
        <div className="hz-pay-amount">
          <span className="hz-pay-overline">{t("Montant de la réservation")}</span>
          <div className="hz-pay-amount-top">
            <span className="hz-pay-number">{new Intl.NumberFormat(locale).format(deposit)} <small>TND</small></span>
            <span className="hz-pay-percent">{t("30 % du loyer")}</span>
          </div>
        </div>
        <div className="hz-transfer">
          <div className="hz-transfer-head">
            <span className="hz-transfer-icon" aria-hidden="true"><Landmark size={19} /></span>
            <div><strong>{t("Virement bancaire")}</strong><small>{t("Coordonnées du bénéficiaire")}</small></div>
          </div>
          <div className="hz-transfer-rib">
            <small>{settings?.companyBankName ? `RIB · ${settings.companyBankName}` : "RIB"}</small>
            <strong>{settings ? settings.companyRib || t("Communiqué par notre équipe sur demande") : "…"}</strong>
          </div>
        </div>

        <form className="hz-pay-form" onSubmit={submit} noValidate>
          <div className="hz-form-title"><h3>{t("Votre justificatif")}</h3><small>{t("Champs requis")}</small></div>
          <div className="hz-pay-field">
            <label htmlFor="hz-pay-name">{t("Nom complet du payeur")}</label>
            <input id="hz-pay-name" className="hz-pay-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={120}
              placeholder={t("Ex. Nom et prénom")} autoComplete="off" required aria-invalid={Boolean(errors.name)} aria-describedby="hz-pay-name-hint hz-pay-name-error" />
            <small id="hz-pay-name-hint" className="hz-field-hint">{t("Le nom doit correspondre à celui du reçu.")}</small>
            <p id="hz-pay-name-error" className="hz-pay-error">{errors.name}</p>
          </div>
          <div className="hz-pay-field">
            <label htmlFor="hz-pay-amount">{t("Montant versé")}</label>
            <div className="hz-amount-input">
              <input id="hz-pay-amount" className="hz-pay-input" type="number" inputMode="decimal" min={deposit} step="0.001" value={amount}
                onChange={(event) => setAmount(event.target.value)} placeholder={t("Ex. {n}", { n: deposit })} required
                aria-invalid={Boolean(errors.amount)} aria-describedby="hz-pay-amount-hint hz-pay-amount-error" />
              <span>TND</span>
            </div>
            <small id="hz-pay-amount-hint" className="hz-field-hint">{t("Montant requis : {amount} (30 % du loyer).", { amount: money(deposit, locale) })}</small>
            <p id="hz-pay-amount-error" className="hz-pay-error">{errors.amount}</p>
          </div>
          <div>
            <span className="hz-proof-label" id="hz-proof-label">{t("Preuve de paiement")}</span>
            <input ref={fileInput} type="file" accept={PROOF_TYPES.join(",")} hidden aria-labelledby="hz-proof-label" onChange={(event) => pick(event.target.files?.[0])} />
            <div className={`hz-proof-card${file ? " has-file" : ""}`}>
              <span className="hz-proof-icon" aria-hidden="true"><ReceiptText size={19} /></span>
              <div>
                <strong>{file ? file.name : t("Ajouter votre reçu")}</strong>
                <small>{file ? t("{n} Ko · fichier sélectionné", { n: Math.max(1, Math.round(file.size / 1024)) }) : t("Photo ou PDF · 10 Mo max.")}</small>
              </div>
              <button type="button" id="hz-proof-choose" className="hz-proof-button" onClick={() => fileInput.current?.click()}>{file ? t("Remplacer") : t("Ajouter")}</button>
              {file && <button type="button" className="hz-proof-remove" onClick={() => { setFile(null); if (fileInput.current) fileInput.current.value = ""; }}>{t("Retirer le fichier")}</button>}
            </div>
            <p className="hz-pay-error" role="alert">{errors.proof}</p>
          </div>
          <label className="hz-payer-check">
            <input id="hz-pay-match" type="checkbox" checked={match} onChange={(event) => setMatch(event.target.checked)} required aria-invalid={Boolean(errors.match)} />
            <span>{t("Je confirme que le nom saisi correspond exactement au nom figurant sur le reçu.")}</span>
          </label>
          <p className="hz-pay-error">{errors.match}</p>
          <p className="hz-pay-notice"><ShieldCheck size={16} aria-hidden="true" /><span>{t("Votre réservation reste soumise à la vérification du paiement et à la validation officielle.")}</span></p>
          {failure && (
            <p role="alert" className="hz-error">
              {failure}
              {failure.includes("identité") || failure.includes("identity") ? <> <Link href="/profil/verification">{t("Vérifier mon identité")}</Link></> : null}
            </p>
          )}
          <button type="submit" className="hz-action" disabled={busy}>
            {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Envoyer pour vérification")}<ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </Dialog>
  );
}

// « Prêt à réserver ce logement ? » after a completed visit.
function BookingPage({ visit }: { visit: MyVisit }) {
  const t = useT();
  const locale = useIntlLocale();
  const [paying, setPaying] = useState(false);
  const deposit = bookingDeposit(visit);
  const when = visitDisplayTime(visit);

  if (!canBookAfterVisit(visit)) {
    const kind = visitHistoryKind(visit);
    return (
      <>
        <HzHeader title="Réservation" back={`/mon-logement/visites/${visit.id}`} crumb="Mes visites" />
        <div className="hz-body">
          <section className="hz-empty">
            <span className="hz-emblem" aria-hidden="true"><Info size={26} /></span>
            <h2>{t(kind === "verifying" ? "Réservation en vérification" : kind === "reserved" ? "Réservation confirmée" : "Réservation indisponible")}</h2>
            <p>{t("Retrouvez l’état de cette visite dans votre historique.")}</p>
            <Link href={kind === "verifying" ? `/mon-logement/visites/${visit.id}/paiement` : `/mon-logement/visites/${visit.id}`} className="hz-action">{t("Voir le détail")}</Link>
          </section>
        </div>
      </>
    );
  }

  return (
    <div className="hz-booking">
      <header className="hz-booking-header">
        <Link className="hz-round flat" href={`/mon-logement/visites/${visit.id}`} aria-label={t("Retour")}><ArrowLeft size={19} aria-hidden="true" /></Link>
        <span className="hz-breadcrumb">{t("Mes visites")}</span>
        <Wordmark />
      </header>
      <div className="hz-booking-intro">
        <span className="hz-booking-visit"><Check size={14} aria-hidden="true" />{t("Visite effectuée")}</span>
        <h1>{t("Prêt à réserver ce logement ?")}</h1>
        <p>{t("Votre visite est terminée. Vous pouvez maintenant poursuivre votre réservation en toute simplicité.")}</p>
      </div>
      <div className="hz-booking-content">
        <section className="hz-booking-property" aria-label={t("Logement visité")}>
          <div className="hz-booking-property-main">
            <HzPhoto photo={visit.listing.photo} className="hz-booking-photo" />
            <div>
              <span className="hz-kicker">{t("Votre logement visité")}</span>
              <h2>{visit.listing.title}</h2>
              <HzLocation neighborhood={visit.listing.neighborhood} city={visit.listing.city} />
            </div>
          </div>
          <div className="hz-booking-property-foot"><CalendarDays size={16} aria-hidden="true" /><span>{t("Visite effectuée le {date} · {time}", { date: shortDay(when, locale), time: visit.slot_start })}</span></div>
        </section>
        <section className="hz-booking-journey" aria-labelledby="hz-steps-title">
          <h2 id="hz-steps-title">{t("Les prochaines étapes")}</h2>
          <div className="hz-booking-steps">
            <div className="hz-booking-step"><span className="hz-booking-step-icon" aria-hidden="true"><WalletCards size={19} /></span><div><strong>{t("1. Paiement de réservation")}</strong><small>{t("Virement et justificatif.")}</small></div></div>
            <div className="hz-booking-step"><span className="hz-booking-step-icon" aria-hidden="true"><Check size={19} /></span><div><strong>{t("2. Validation")}</strong><small>{t("Vérification de votre dossier.")}</small></div></div>
            <div className="hz-booking-step"><span className="hz-booking-step-icon" aria-hidden="true"><House size={19} /></span><div><strong>{t("3. Emménagement")}</strong><small>{t("Votre dossier après validation.")}</small></div></div>
          </div>
        </section>
        <p className="hz-booking-notice"><Info size={16} aria-hidden="true" /><span>{t("La réservation reste soumise à la disponibilité du logement et à sa validation.")}</span></p>
        {!deposit && <p className="hz-booking-notice"><Info size={16} aria-hidden="true" /><span>{t("La réservation en ligne sera bientôt disponible. Contactez notre équipe.")}</span></p>}
      </div>
      <div className="hz-booking-footer">
        <button type="button" className="hz-action" onClick={() => setPaying(true)} disabled={!deposit}>{t("Confirmer ma réservation")}<ArrowRight size={17} aria-hidden="true" /></button>
        <Link href="/mon-logement/visites?tab=historique" className="hz-booking-back">{t("Retour à mes visites")}</Link>
      </div>
      {paying && deposit && <PaymentSheet visit={visit} deposit={deposit} onClose={() => setPaying(false)} />}
    </div>
  );
}

type PayState = "verifying" | "validated" | "rejected";

function payState(visit: MyVisit): PayState {
  const payment = visit.booking?.payment;
  if (payment?.status === "rejected") return "rejected";
  if (payment?.status === "reconciled") return "validated";
  return "verifying";
}

// Payment feedback + progress (also shown in the popup right after sending).
function PayFeedback({ visit }: { visit: MyVisit }) {
  const t = useT();
  const locale = useIntlLocale();
  const state = payState(visit);
  const payment = visit.booking?.payment ?? null;
  const confirmed = visitHistoryKind(visit) === "reserved";
  const title = state === "rejected" ? "Paiement non validé" : confirmed ? "Réservation confirmée" : state === "validated" ? "Paiement validé" : "Paiement en vérification";
  const text = state === "rejected"
    ? "Votre paiement n’a pas pu être vérifié. Contactez notre équipe pour régulariser votre réservation."
    : confirmed ? "Votre paiement est validé et votre réservation confirmée. Retrouvez la suite dans Emménagement."
      : state === "validated" ? "Votre paiement est validé. AlmaDwell finalise la validation de votre réservation."
        : "Vos informations de paiement sont en cours de vérification. Votre réservation n’est pas encore confirmée.";
  const step = confirmed ? 3 : state === "validated" ? 2 : 1;

  return (
    <>
      <section className={`hz-pay-feedback ${state === "verifying" ? "wait" : state}`}>
        <span className="hz-pay-feedback-icon" aria-hidden="true">{state === "verifying" ? <Hourglass size={24} /> : state === "rejected" ? <X size={24} /> : <ShieldCheck size={24} />}</span>
        <h2>{t(title)}</h2>
        <p>{t(text)}</p>
        {payment && <span className="hz-pay-number">{new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(payment.amount_tnd)} <small>TND</small></span>}
        {payment && <p>{t("Montant déclaré")}</p>}
      </section>
      <PayProperty visit={visit} />
      {payment?.proof_name && <div className="hz-receipt-summary"><strong>{t("Justificatif associé à votre demande")}</strong>{payment.proof_name}</div>}
      <div className="hz-pay-progress" aria-label={t("Suivi du paiement")}>
        <div className="hz-pay-progress-step done"><span aria-hidden="true"><Check size={14} /></span>{t("Justificatif transmis")}</div>
        <div className={`hz-pay-progress-step ${step > 1 ? "done" : "current"}`} aria-current={step === 1 ? "step" : undefined}><span aria-hidden="true">{step > 1 ? <Check size={14} /> : <Hourglass size={14} />}</span>{t(step > 1 ? "Paiement validé" : "En vérification")}</div>
        <div className={`hz-pay-progress-step ${step > 2 ? "done" : step === 2 ? "current" : ""}`} aria-current={step === 2 ? "step" : undefined}><span aria-hidden="true">{step > 2 ? <Check size={14} /> : <ShieldCheck size={14} />}</span>{t("Validation")}</div>
      </div>
      <p className="hz-pay-notice"><Info size={16} aria-hidden="true" /><span>{t("La réservation ne sera confirmée qu’après validation du paiement et des conditions requises.")}</span></p>
    </>
  );
}

// « Suivi de ma réservation » after the payment was sent.
function PaymentTracking({ visit, sent }: { visit: MyVisit; sent: boolean }) {
  const t = useT();
  const [popup, setPopup] = useState(sent);
  if (!visit.booking) {
    return (
      <>
        <HzHeader title="Suivi de ma réservation" back={`/mon-logement/visites/${visit.id}`} crumb="Mes visites" />
        <div className="hz-body"><section className="hz-empty"><h2>{t("Aucune réservation transmise pour cette visite.")}</h2><Link href={`/mon-logement/visites/${visit.id}`} className="hz-action">{t("Voir le détail")}</Link></section></div>
      </>
    );
  }
  const confirmed = visitHistoryKind(visit) === "reserved";
  return (
    <>
      <HzHeader title="Suivi de ma réservation" subtitle="Retrouvez l’état de votre paiement." back="/mon-logement/visites?tab=historique" crumb="Mes visites" />
      <div className="hz-body hz-pay-tracking">
        <PayFeedback visit={visit} />
        {confirmed
          ? <Link href="/mon-logement/emmenagement" className="hz-action">{t("Suivre mon emménagement")}</Link>
          : <Link href="/mon-logement/visites?tab=historique" className="hz-action">{t("Retour à mes visites")}</Link>}
      </div>
      {popup && (
        <Dialog title={t("Suivi du paiement")} variant="sheet" onClose={() => setPopup(false)}>
          <button type="button" className="sheet-close" onClick={() => setPopup(false)} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
          <div className="hz-pay">
            <PayFeedback visit={visit} />
            <button type="button" className="hz-action" onClick={() => setPopup(false)}>{t("Suivre mon paiement")}<ArrowRight size={17} aria-hidden="true" /></button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function VisitBooking({ id }: { id: string }) {
  const { state, retry } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ visits }) => {
        const visit = visits.find((item) => item.id === id);
        return visit ? <BookingPage visit={visit} /> : <VisitNotFound />;
      }}
    </HousingGate>
  );
}

export function VisitPaymentTracking({ id, sent }: { id: string; sent: boolean }) {
  const { state, retry } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ visits }) => {
        const visit = visits.find((item) => item.id === id);
        return visit ? <PaymentTracking visit={visit} sent={sent} /> : <VisitNotFound />;
      }}
    </HousingGate>
  );
}
