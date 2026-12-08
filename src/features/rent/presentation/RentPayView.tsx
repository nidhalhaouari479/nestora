"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Banknote, ChevronRight, Copy, Landmark, ReceiptText, ShieldCheck } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import {
  MAX_PROOF_BYTES, PROOF_TYPES, RentActionError, formatAmount, formatMonth, rentErrorMessage, submitRentPayment,
  type RentLine, type RentView,
} from "../application/rent";
import { useRent } from "../application/use-rent";
import { RENT_HOME, RentGate, RentHead, collectorName } from "./RentParts";
import { RentReadySheet } from "./RentSheets";

export type PayMode = "bank" | "cash" | "cash-declare";

const PAYABLE = new Set(["due", "ready", "correction"]);

// "Régler mon loyer" (prototype renderRentPay): bank transfer with proof, or cash (ready for the
// collector / declare a cash payment with the receipt).
export function RentPayView({ mode }: { mode: PayMode | null }) {
  const t = useT();
  const { state, retry } = useRent();
  return (
    <RentGate state={state} retry={retry} title={t("Régler mon loyer")}>
      {(view) => <RentPay view={view} initialMode={mode} />}
    </RentGate>
  );
}

function RentPay({ view, initialMode }: { view: RentView; initialMode: PayMode | null }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const line = view.current;
  const payable = PAYABLE.has(line.state);
  const [mode, setMode] = useState<PayMode>(initialMode ?? (line.method === "cash" ? "cash" : "bank"));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!payable) router.replace(RENT_HOME);
  }, [payable, router]);
  if (!payable) return null;

  const collector = collectorName(view.lease.collected_by, t);
  const pressed = mode === "cash-declare" ? "cash" : mode;

  return (
    <div className="rent-page">
      <RentHead title={t("Régler mon loyer")} sub={t("Déclarez votre règlement pour le mois de {month}.", { month: formatMonth(line.month, locale).toLowerCase() })} />
      <div className="rent-seg" role="group" aria-label={t("Mode de paiement")}>
        <button type="button" aria-pressed={pressed === "bank"} onClick={() => setMode("bank")}><Landmark size={15} aria-hidden="true" />{t("Virement bancaire")}</button>
        <button type="button" aria-pressed={pressed === "cash"} onClick={() => setMode("cash")}><Banknote size={15} aria-hidden="true" />{t("Espèces")}</button>
      </div>
      <div className="rent-pay-amount">
        <div className="rent-overline">{t("Montant du loyer à régler · {month}", { month: formatMonth(line.month, locale) })}</div>
        <div className="rent-number">{formatAmount(line.amount, locale)} <small>TND</small></div>
      </div>

      {mode === "cash" ? (
        <>
          <div className="rent-subtle">{t("Collecte par :")} <b>{collector}</b></div>
          {line.state === "ready" ? (
            <div className="rent-note"><strong>{t("En attente de collecte")}</strong>{t("Votre déclaration est déjà enregistrée.")}</div>
          ) : (
            <button type="button" className="rent-cash-card is-first" onClick={() => setReady(true)}>
              <span className="rent-icon" aria-hidden="true"><Banknote size={20} /></span>
              <div><strong>{t("Mon loyer est prêt")}</strong><p>{t("Indiquez que votre loyer est disponible pour la collecte. Aucun paiement n’est confirmé à ce stade.")}</p></div>
              <ChevronRight className="rent-chev" size={17} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="rent-cash-card" onClick={() => setMode("cash-declare")}>
            <span className="rent-icon" aria-hidden="true"><ReceiptText size={20} /></span>
            <div><strong>{t("Déclarer mon paiement")}</strong><p>{t("Vous avez déjà remis votre loyer ? Ajoutez le reçu remis par le bénéficiaire.")}</p></div>
            <ChevronRight className="rent-chev" size={17} aria-hidden="true" />
          </button>
        </>
      ) : (
        <RentProofForm key={mode} view={view} line={line} cash={mode === "cash-declare"} collector={collector} />
      )}

      {ready && (
        <RentReadySheet line={line} view={view} onClose={() => setReady(false)} onDone={() => router.push(RENT_HOME)} />
      )}
    </div>
  );
}

function RentProofForm({ view, line, cash, collector }: { view: RentView; line: RentLine; cash: boolean; collector: string }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const rib = view.lease.bank.rib.trim();

  function choose(selected: File | undefined) {
    if (!selected) return;
    if (!PROOF_TYPES.includes(selected.type) || !selected.size || selected.size > MAX_PROOF_BYTES) {
      setError(t("Choisissez une image ou un PDF de 10 Mo maximum."));
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFile(selected);
    setError("");
  }

  function preview() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 300_000);
  }

  async function copyRib() {
    try {
      await navigator.clipboard.writeText(rib);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount.replace(",", "."));
    const message = !cash && name.trim().length < 2 ? t("Indiquez le nom complet du payeur.")
      : !amount || !Number.isFinite(value) || Math.abs(value - line.amount) > 0.0005 ? t("Indiquez le montant du loyer de {amount}.", { amount: `${formatAmount(line.amount, locale)} TND` })
        : !date || date > view.today ? t("Indiquez une date de paiement valide.")
          : !file ? t("Ajoutez votre justificatif.")
            : !checked ? t("Confirmez les informations du reçu.") : "";
    if (message || !file) {
      setError(message);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitRentPayment({ leaseId: view.lease.id, month: line.month, method: cash ? "cash" : "bank", payerName: cash ? "" : name.trim(), amount: value, paidOn: date, file });
      router.push(`${RENT_HOME}?suivi=1`);
    } catch (cause) {
      setError(t(rentErrorMessage(cause instanceof RentActionError ? cause.code : "error")));
      setBusy(false);
    }
  }

  return (
    <>
      {cash ? (
        <div className="rent-notice"><Banknote size={17} aria-hidden="true" /><span>{t("Déclaration d’un paiement en espèces remis à {collector}. Joignez le reçu correspondant.", { collector })}</span></div>
      ) : (
        <div className="rent-transfer">
          <div className="rent-transfer-head">
            <div className="rent-transfer-icon" aria-hidden="true"><Landmark size={20} /></div>
            <div><strong>{t("Virement bancaire")}</strong><small>{t("Bénéficiaire : {collector}", { collector })}{view.lease.bank.name ? ` · ${view.lease.bank.name}` : ""}</small></div>
          </div>
          <div className="rent-transfer-rib">
            <div><small>{t("RIB")}</small><strong dir="ltr">{rib || t("Communiqué par {collector} sur demande", { collector })}</strong></div>
            {rib && <button type="button" onClick={() => void copyRib()}><Copy size={13} aria-hidden="true" /> {copied ? t("Copié") : t("Copier")}</button>}
          </div>
        </div>
      )}
      {line.state === "correction" && (
        <div className="rent-note"><strong>{t("Justificatif à corriger")}</strong>{line.correctionNote ?? t("Le justificatif transmis doit être corrigé.")}</div>
      )}
      <form className="rent-form" onSubmit={(event) => void submit(event)} noValidate>
        <div className="rent-form-title"><h3>{t("Votre justificatif")}</h3><small>{t("Champs requis")}</small></div>
        {!cash && (
          <div className="rent-field">
            <label htmlFor="rent-name">{t("Nom complet du payeur")}</label>
            <input className="rent-input" id="rent-name" maxLength={120} placeholder={t("Nom et prénom")} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            <small className="rent-hint">{t("Tel qu’indiqué sur le reçu.")}</small>
          </div>
        )}
        <div className="rent-field">
          <label htmlFor="rent-amount">{t("Montant versé")}</label>
          <div className="rent-amount-input">
            <input className="rent-input" id="rent-amount" type="number" min="0.001" step="0.001" inputMode="decimal" placeholder={String(line.amount)}
              value={amount} onChange={(event) => setAmount(event.target.value)} />
            <span>TND</span>
          </div>
        </div>
        <div className="rent-field">
          <label htmlFor="rent-date">{t("Date du paiement")}</label>
          <input className="rent-input" id="rent-date" type="date" max={view.today} value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="rent-field">
          <label htmlFor="rent-file">{cash ? t("Reçu de paiement") : t("Justificatif de virement")}</label>
          <input ref={fileInput} type="file" id="rent-file" accept={PROOF_TYPES.join(",")} hidden onChange={(event) => choose(event.target.files?.[0])} />
          <div className={`rent-proof ${file ? "has-file" : ""}`}>
            <span className="rent-proof-icon" aria-hidden="true"><ReceiptText size={20} /></span>
            <div>
              <strong>{file ? file.name : t("Ajouter votre reçu")}</strong>
              <small>{file ? t("Fichier sélectionné · {size} Ko", { size: Math.max(1, Math.round(file.size / 1024)) }) : t("Photo ou PDF · 10 Mo max.")}</small>
            </div>
            <button type="button" className="rent-proof-button" onClick={() => fileInput.current?.click()}>{file ? t("Remplacer") : t("Ajouter")}</button>
            {file && (
              <>
                <button type="button" className="rent-proof-remove" onClick={() => { setFile(null); if (fileInput.current) fileInput.current.value = ""; }}>{t("Retirer")}</button>
                <button type="button" className="rent-file-preview" onClick={preview}>{t("Consulter le fichier")}</button>
              </>
            )}
          </div>
        </div>
        <label className="rent-check">
          <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
          <span>{cash ? t("Je confirme que les informations correspondent au reçu de paiement en espèces.") : t("Je confirme que le nom et les informations correspondent au reçu de virement.")}</span>
        </label>
        <p className="rent-error" role="alert">{error}</p>
        <div className="rent-notice"><ShieldCheck size={17} aria-hidden="true" /><span>{t("Le paiement reste en vérification jusqu’à la validation AlmaDwell.")}</span></div>
        <button type="submit" className="rent-btn" disabled={busy}>{busy ? t("Envoi en cours…") : t("Envoyer pour vérification")} <ArrowRight size={17} aria-hidden="true" /></button>
      </form>
    </>
  );
}
