"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, Landmark, Loader2, ReceiptText, ShieldCheck, X } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { useAppSettings } from "@/shared/application/app-settings";
import { applyReferralCode, checkReferralCode, formatTnd, normalizeCode, REFERRAL_MESSAGES } from "@/features/wallet/application/wallet";
import { PROOF_MAX_BYTES, PROOF_TYPES, submitInstantBooking } from "../application/holds";
import { Dialog } from "./Dialog";

const DEMO_RIB = "10 006 0001234567890 25";

type Props = {
  holdId: string;
  minimum: number;
  onClose: () => void;
  onDone: (result: { case_reference: string; payment_reference: string }) => void;
};

// Instant Booking: company RIB, minimum amount, payer name, amount, payment proof and optional referral code.
export function InstantBookingSheet({ holdId, minimum, onClose, onDone }: Props) {
  const t = useT();
  const locale = useIntlLocale();
  const settings = useAppSettings();
  const fileInput = useRef<HTMLInputElement>(null);
  const [payer, setPayer] = useState("");
  const [amount, setAmount] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [referral, setReferral] = useState("");
  const [matches, setMatches] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pickFile(file: File | undefined) {
    setErrors((current) => ({ ...current, proof: "" }));
    if (!file) return;
    if (!PROOF_TYPES.includes(file.type)) {
      setErrors((current) => ({ ...current, proof: t("Ajoutez une photo (JPG, PNG, WEBP, HEIC) ou un PDF.") }));
      return;
    }
    if (file.size > PROOF_MAX_BYTES) {
      setErrors((current) => ({ ...current, proof: t("Le fichier dépasse 10 Mo.") }));
      return;
    }
    setProof(file);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const value = Number.parseInt(amount, 10);
    const next: Record<string, string> = {};
    if (payer.trim().length < 3) next.payer = t("Indiquez le nom complet de la personne qui a effectué le virement.");
    if (!Number.isFinite(value) || value < minimum) next.amount = t("Le montant minimum est de {n} TND.", { n: minimum });
    if (!proof) next.proof = t("Ajoutez la preuve de paiement.");
    if (!matches) next.matches = t("Confirmez que le nom correspond au reçu.");
    if (referral && referral.length !== 6) next.referral = t(REFERRAL_MESSAGES.format);
    setErrors(next);
    setFailure(null);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      // The referral code is checked before the booking so a typo never blocks it afterwards.
      if (referral) {
        const check = await checkReferralCode(referral);
        if (!check.valid) {
          setErrors({ referral: t(REFERRAL_MESSAGES[check.reason]) });
          return;
        }
      }
      const result = await submitInstantBooking(holdId, payer.trim(), value, proof!);
      if (referral) {
        await applyReferralCode(result.case_id, referral).catch((cause) => console.warn("[referral]", cause));
      }
      onDone(result);
    } catch (cause) {
      setFailure(cause instanceof Error ? t(cause.message) : t("Impossible d’envoyer votre Instant Booking. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t("Instant Booking")} onClose={busy ? () => undefined : onClose} variant="sheet">
      <button type="button" className="sheet-close" onClick={onClose} disabled={busy} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      <div className="hz-pay">
        <div className="hz-pay-intro"><p>{t("Effectuez le virement puis ajoutez les informations exactes du reçu.")}</p></div>
        <div className="hz-pay-amount">
          <span className="hz-pay-overline">{t("Montant minimum requis")}</span>
          <div className="hz-pay-amount-top"><span className="hz-pay-number">{new Intl.NumberFormat(locale).format(minimum)} <small>TND</small></span></div>
        </div>
        <div className="hz-transfer">
          <div className="hz-transfer-head">
            <span className="hz-transfer-icon" aria-hidden="true"><Landmark size={19} /></span>
            <div><strong>{t("Virement bancaire")}</strong><small>{t("Coordonnées du bénéficiaire")}</small></div>
          </div>
          <div className="hz-transfer-rib">
            <small>{settings?.companyBankName ? `RIB · ${settings.companyBankName}` : "RIB"}</small>
            <strong>{settings ? settings.companyRib || DEMO_RIB : "…"}</strong>
            {settings && !settings.companyRib && <small>{t("Données de démonstration")}</small>}
          </div>
        </div>

        <form className="hz-pay-form" onSubmit={submit} noValidate>
          <div className="hz-pay-field">
            <label htmlFor="ib-payer">{t("Nom complet du payeur")}</label>
            <input id="ib-payer" className="hz-pay-input" value={payer} onChange={(event) => setPayer(event.target.value)} placeholder={t("Ex. Nom et prénom")}
              autoComplete="name" aria-invalid={Boolean(errors.payer)} aria-describedby="ib-payer-error" />
            <p id="ib-payer-error" className="hz-pay-error">{errors.payer}</p>
          </div>
          <div className="hz-pay-field">
            <label htmlFor="ib-amount">{t("Montant versé")}</label>
            <div className="hz-amount-input">
              <input id="ib-amount" className="hz-pay-input" value={amount} onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))} inputMode="numeric"
                placeholder={t("Ex. {n}", { n: Math.max(minimum, 300) })} aria-invalid={Boolean(errors.amount)} aria-describedby="ib-amount-error" />
              <span>TND</span>
            </div>
            <p id="ib-amount-error" className="hz-pay-error">{errors.amount}</p>
          </div>
          <div>
            <span className="hz-proof-label" id="ib-proof-label">{t("Preuve de paiement")}</span>
            <input ref={fileInput} type="file" accept={PROOF_TYPES.join(",")} hidden aria-labelledby="ib-proof-label" onChange={(event) => pickFile(event.target.files?.[0])} />
            <div className={`hz-proof-card${proof ? " has-file" : ""}`}>
              <span className="hz-proof-icon" aria-hidden="true"><ReceiptText size={19} /></span>
              <div><strong>{proof ? proof.name : t("Ajouter votre reçu")}</strong><small>{t("Photo ou PDF · 10 Mo max.")}</small></div>
              <button type="button" className="hz-proof-button" onClick={() => fileInput.current?.click()}>{proof ? t("Remplacer") : t("Ajouter")}</button>
            </div>
            <p className="hz-pay-error" role="alert">{errors.proof}</p>
          </div>
          <div className="hz-pay-field">
            <label htmlFor="ib-referral">{t("Code de parrainage (facultatif)")}</label>
            <input id="ib-referral" className="hz-pay-input" value={referral} onChange={(event) => setReferral(normalizeCode(event.target.value))}
              placeholder="123K34" maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-invalid={Boolean(errors.referral)} aria-describedby="ib-referral-hint" />
            <small id="ib-referral-hint" className="hz-field-hint">
              {errors.referral ? <span role="alert" className="hz-pay-error">{errors.referral}</span>
                : settings && settings.referralUserReward > 0 ? t("Vous recevez {amount} dans votre portefeuille dès que votre paiement est confirmé.", { amount: formatTnd(settings.referralUserReward) }) : null}
            </small>
          </div>
          <label className="hz-payer-check">
            <input type="checkbox" checked={matches} onChange={(event) => setMatches(event.target.checked)} aria-invalid={Boolean(errors.matches)} />
            <span>{t("Je confirme que le nom saisi correspond exactement au nom figurant sur le reçu.")}</span>
          </label>
          <p className="hz-pay-error">{errors.matches}</p>
          {failure && <p role="alert" className="hz-error">{failure}</p>}
          <p className="hz-pay-notice"><ShieldCheck size={16} aria-hidden="true" /><span>{t("L’envoi ne confirme pas encore la location. Le statut du paiement et les prochaines étapes apparaîtront dans Mon logement.")}</span></p>
          <button type="submit" className="hz-action" disabled={busy}>
            {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Envoyer pour vérification")}<ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </Dialog>
  );
}
