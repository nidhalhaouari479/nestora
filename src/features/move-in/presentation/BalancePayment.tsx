"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAppSettings } from "@/shared/application/app-settings";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { PROOF_MAX_BYTES, PROOF_TYPES, submitBalance } from "../application/move-in";
import { dossierQuery, useMoveIn, useSelectedDossier } from "../application/use-move-in";
import { MoveGate, MoveHead, MoveIcon, PropertySummary, formatAmount } from "./parts";

type Errors = Partial<Record<"name" | "amount" | "file" | "check" | "form", string>>;

// Step 3 · "Paiement du solde": company RIB, amount due, payer name, amount and payment proof.
export function BalancePayment({ wanted }: { wanted?: string | null }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const settings = useAppSettings();
  const { state, retry } = useMoveIn();
  const dossiers = state.status === "ready" ? state.data.dossiers : [];
  const selected = useSelectedDossier(dossiers, wanted);
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const query = selected ? dossierQuery(selected.dossier.case_id) : "";

  function pick(next: File | undefined) {
    setErrors((current) => ({ ...current, file: undefined }));
    if (!next) return;
    if (!PROOF_TYPES.includes(next.type) || next.size <= 0 || next.size > PROOF_MAX_BYTES) {
      setErrors((current) => ({ ...current, file: t("Choisissez une image ou un PDF de 10 Mo maximum.") }));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFile(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected?.dossier.lease || busy) return;
    const due = selected.journey.due;
    const value = Number(amount.replace(",", "."));
    const next: Errors = {};
    if (name.trim().length < 2) next.name = t("Indiquez le nom complet du payeur.");
    if (!amount || !Number.isFinite(value) || value < due) next.amount = t("Le montant requis est de {amount}.", { amount: formatAmount(due, locale) });
    if (!file) next.file = t("Ajoutez un justificatif.");
    if (!checked) next.check = t("Confirmez la correspondance du nom.");
    setErrors(next);
    if (Object.keys(next).length) {
      const first = next.name ? "mv-b-name" : next.amount ? "mv-b-amount" : next.file ? "mv-b-choose" : "mv-b-check";
      document.getElementById(first)?.focus();
      return;
    }
    setBusy(true);
    try {
      await submitBalance(selected.dossier.lease.id, name.trim(), value, file!);
      router.push(`/mon-logement/emmenagement/etape/3${query}`);
    } catch (cause) {
      setErrors({ form: cause instanceof Error ? t(cause.message) : t("Une erreur est survenue. Réessayez.") });
      setBusy(false);
    }
  }

  return (
    <div className="mv-page mv-v3-page">
      <MoveHead back={`/mon-logement/emmenagement${query}`} backLabel="Emménagement" title="Paiement du solde"
        sub={t("Étape 3 sur 6 · Finalisez le règlement du premier mois.")} />
      <MoveGate state={state} retry={retry}>
        {() => {
          if (!selected || selected.journey.state !== "balance" || !selected.dossier.lease) {
            return (
              <div className="mv-empty">
                <div className="mv-emblem"><MoveIcon name="receipt" /></div>
                <h2>{t("Aucun solde à régler")}</h2>
                <p>{t("Le paiement du solde s’ouvre après la validation de votre contrat.")}</p>
                <Link className="mv-action" href={`/mon-logement/emmenagement${query}`}>{t("Retour à l’emménagement")}<MoveIcon name="arrow" /></Link>
              </div>
            );
          }
          const { dossier, journey } = selected;
          const pct = journey.rent > 0 ? Math.round((journey.due / journey.rent) * 100) : null;
          const rib = settings ? settings.companyRib : "…";
          return (
            <>
              <div className="mv-stephead"><span className="active">{t("01 · Paiement")}</span><span>{t("02 · Vérification")}</span></div>
              <span className="mv-pay-tag"><MoveIcon name="check" />{t("Contrat approuvé")}</span>
              <PropertySummary dossier={dossier} />
              <div className="mv-pay-amount">
                <div className="mv-pay-overline">{t("Montant restant à payer")}</div>
                <div className="mv-pay-amount-top">
                  <div className="mv-pay-number">{new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(journey.due)} <small>TND</small></div>
                  {pct !== null && <span className="mv-pay-percent">{t("{pct} % du loyer", { pct })}</span>}
                </div>
              </div>
              {journey.balanceRejected && <p className="mv-alert" role="status"><MoveIcon name="info" />{t("Votre précédent justificatif n’a pas pu être validé. Transmettez un nouveau justificatif.")}</p>}
              <div className="mv-transfer">
                <div className="mv-transfer-head">
                  <span className="mv-transfer-icon"><MoveIcon name="wallet" /></span>
                  <div><strong>{t("Virement bancaire")}</strong><small>{t("Coordonnées du bénéficiaire")}</small></div>
                </div>
                <div className="mv-transfer-rib">
                  <small>{t("RIB de la société")}{settings?.companyBankName ? ` · ${settings.companyBankName}` : ""}</small>
                  <strong dir="ltr">{rib || t("Coordonnées communiquées par AlmaDwell")}</strong>
                </div>
              </div>
              <form className="mv-form" onSubmit={submit} noValidate>
                <div className="mv-form-title"><h3>{t("Votre justificatif")}</h3><small>{t("Champs requis")}</small></div>
                <div className="mv-field">
                  <label htmlFor="mv-b-name">{t("Nom complet du payeur")}</label>
                  <input id="mv-b-name" className="mv-input" value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Ex. Nom et prénom")}
                    maxLength={120} autoComplete="name" aria-invalid={Boolean(errors.name)} aria-describedby="mv-b-name-hint" />
                  <small id="mv-b-name-hint" className="mv-hint">{t("Le nom doit correspondre à celui du reçu.")}</small>
                  {errors.name && <p className="mv-error" role="alert">{errors.name}</p>}
                </div>
                <div className="mv-field">
                  <label htmlFor="mv-b-amount">{t("Montant versé")}</label>
                  <div className="mv-amount-input">
                    <input id="mv-b-amount" className="mv-input" type="number" inputMode="decimal" step="0.001" min={journey.due} value={amount}
                      onChange={(event) => setAmount(event.target.value)} placeholder={t("Ex. {amount}", { amount: journey.due })} aria-invalid={Boolean(errors.amount)} dir="ltr" />
                    <span>TND</span>
                  </div>
                  {errors.amount && <p className="mv-error" role="alert">{errors.amount}</p>}
                </div>
                <div className="mv-field">
                  <span className="mv-field-label" id="mv-b-proof-label">{t("Preuve de paiement")}</span>
                  <input ref={fileInput} type="file" accept={PROOF_TYPES.join(",")} hidden onChange={(event) => pick(event.target.files?.[0])} aria-labelledby="mv-b-proof-label" />
                  <div className={`mv-proof${file ? " has-file" : ""}`}>
                    <span className="mv-proof-icon"><MoveIcon name="receipt" /></span>
                    <div>
                      <strong>{file ? file.name : t("Ajouter votre reçu")}</strong>
                      <small>{file ? t("{size} Ko · fichier sélectionné", { size: Math.max(1, Math.round(file.size / 1024)) }) : t("Photo ou PDF · 10 Mo max.")}</small>
                    </div>
                    <button id="mv-b-choose" type="button" className="mv-proof-button" onClick={() => fileInput.current?.click()}>{file ? t("Remplacer") : t("Ajouter")}</button>
                    {file && <button type="button" className="mv-proof-remove" onClick={() => { setFile(null); if (fileInput.current) fileInput.current.value = ""; }}>{t("Retirer le fichier")}</button>}
                  </div>
                  {errors.file && <p className="mv-error" role="alert">{errors.file}</p>}
                </div>
                <label className="mv-check">
                  <input id="mv-b-check" type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} aria-invalid={Boolean(errors.check)} />
                  <span>{t("Je confirme que le nom saisi correspond exactement au nom figurant sur le reçu.")}</span>
                </label>
                {errors.check && <p className="mv-error" role="alert">{errors.check}</p>}
                <div className="mv-notice"><MoveIcon name="shield" /><span>{t("Le solde sera validé après vérification par AlmaDwell.")}</span></div>
                {errors.form && <p className="mv-error" role="alert">{errors.form}</p>}
                <button type="submit" className="mv-action" disabled={busy}>
                  {busy && <Loader2 className="spin-icon" size={16} aria-hidden="true" />}{t("Envoyer pour vérification")}<MoveIcon name="arrow" />
                </button>
              </form>
            </>
          );
        }}
      </MoveGate>
    </div>
  );
}
