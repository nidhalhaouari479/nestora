"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Check, ChevronRight, Eye, EyeOff, KeyRound, Loader2, Mail, MessageSquareText, Phone, ShieldCheck } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { PASSWORD_MIN_LENGTH, formatPhone, isValidEmail, normalizeEmail, normalizePhone } from "@/features/auth/application/credentials";
import { DEMO_CODE, PHONE_CODE_LENGTH, SMS_SERVICE_READY, sendPhoneCode } from "@/features/verification/application/phone-verification";
import {
  cancelEmailChange, cancelPhoneChange, confirmEmailChange, confirmPhoneChange, sendEmailChangeCode, startPhoneChange, type PhoneChangeMode,
} from "../application/account";
import { changePassword, updateProfile, type StudentProfile } from "../application/profile";
import { Done, FormIntro, FormMessage, Sheet } from "./parts";

// Password, phone and e-mail changes (profilePassword, profilePhone/profilePhoneCode,
// profileEmail/profileEmailCode, profileContactChoice). All go through the real account services:
// Supabase Auth for the password, the SMS verification of the profile for the phone (demo code
// while the SMS provider is not connected), a code sent to the new address for the e-mail.

function errorText(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback;
}

function displayPhone(profile: StudentProfile) {
  return profile.phone_number ? `${profile.phone_country_code} ${formatPhone(profile.phone_number)}` : "—";
}

function Busy({ busy }: { busy: boolean }) {
  return busy ? <Loader2 className="spin-icon" size={17} aria-hidden="true" /> : null;
}

// ---------------------------------------------------------------------------
// Mot de passe
// ---------------------------------------------------------------------------
function Secret({ id, label, value, onChange, autoComplete }: { id: string; label: string; value: string; onChange: (value: string) => void; autoComplete: string }) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="profile-secret">
        <input id={id} type={visible ? "text" : "password"} maxLength={128} autoComplete={autoComplete} required value={value} onChange={(event) => onChange(event.target.value)} />
        <button type="button" aria-label={t(visible ? "Masquer le mot de passe" : "Afficher le mot de passe")} onClick={() => setVisible((current) => !current)}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </>
  );
}

export function PasswordSheet({ email, onClose }: { email: string | null; onClose: () => void }) {
  const t = useT();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!current || !next || !confirm) return setError(t("Renseignez les trois champs."));
    if (next.length < PASSWORD_MIN_LENGTH) return setError(t("Utilisez au moins {n} caractères.", { n: PASSWORD_MIN_LENGTH }));
    if (next === current) return setError(t("Choisissez un mot de passe différent."));
    if (next !== confirm) return setError(t("Les nouveaux mots de passe ne correspondent pas."));
    if (!email) return setError(t("Aucune adresse e-mail sur ce compte."));
    setBusy(true);
    setError(null);
    try {
      await changePassword(email, current, next);
      setCurrent(""); setNext(""); setConfirm("");
      setDone(true);
    } catch (cause) {
      setError(t(errorText(cause, "Impossible de changer le mot de passe. Réessayez.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={t("Sécurité du compte")} onClose={onClose}>
      {done ? (
        <Done icon={<Check size={28} />} title={t("Mot de passe modifié")} text={t("Votre nouveau mot de passe est enregistré. Utilisez-le lors de votre prochaine connexion.")}>
          <button type="button" className="profile-btn is-primary" onClick={onClose}>{t("Terminé")}</button>
        </Done>
      ) : (
        <>
          <FormIntro icon={<KeyRound size={22} />} title={t("Modifier mon mot de passe")} text={t("Choisissez un nouveau mot de passe pour votre compte.")} />
          <form onSubmit={submit} noValidate>
            <Secret id="pf-current-password" label={t("Mot de passe actuel")} value={current} onChange={setCurrent} autoComplete="current-password" />
            <Secret id="pf-new-password" label={t("Nouveau mot de passe")} value={next} onChange={setNext} autoComplete="new-password" />
            <Secret id="pf-confirm-password" label={t("Confirmer le nouveau mot de passe")} value={confirm} onChange={setConfirm} autoComplete="new-password" />
            <FormMessage error={error} />
            <button type="submit" className="profile-btn is-primary" disabled={busy}><Busy busy={busy} />{t("Enregistrer")}<Check size={17} aria-hidden="true" /></button>
            <button type="button" className="profile-btn is-outline" onClick={onClose}>{t("Annuler")}</button>
          </form>
        </>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Téléphone
// ---------------------------------------------------------------------------
type PhoneStep = { step: "number" } | { step: "code"; number: string; mode: PhoneChangeMode } | { step: "done"; number: string };

export function PhoneSheet({ profile, pending, onClose, onChanged }: {
  profile: StudentProfile; pending: { number: string } | null; onClose: () => void; onChanged: () => void;
}) {
  const t = useT();
  const pendingDigits = pending ? normalizePhone(pending.number) : "";
  const [step, setStep] = useState<PhoneStep>(pending ? { step: "code", number: pendingDigits, mode: "pending" } : { step: "number" });
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitNumber(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const digits = normalizePhone(value);
    if (!/^\d{8}$/.test(digits)) return setError(t("Saisissez un numéro tunisien de 8 chiffres."));
    setBusy(true);
    setError(null);
    try {
      // Before migration 202612080050: the number is saved (unverified) as before, then confirmed.
      const mode = await startPhoneChange(digits, () => updateProfile({
        firstName: profile.first_name, lastName: profile.last_name, phone: digits, gender: profile.gender,
        channel: profile.preferred_channel, universityId: profile.university_id,
      }));
      await sendPhoneCode(digits);
      setCode("");
      setStep({ step: "code", number: digits, mode });
      if (mode === "legacy") onChanged();
    } catch (cause) {
      setError(t(errorText(cause, "Une erreur est survenue. Réessayez.")));
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    if (busy || step.step !== "code") return;
    if (code.length !== PHONE_CODE_LENGTH) return setError(t("Saisissez les {n} chiffres du code.", { n: PHONE_CODE_LENGTH }));
    setBusy(true);
    setError(null);
    try {
      if (await confirmPhoneChange(code, step.mode)) {
        setStep({ step: "done", number: step.number });
        onChanged();
      } else {
        setError(t("Code incorrect. Vérifiez le SMS ou demandez un nouveau code."));
      }
    } catch (cause) {
      setError(t(errorText(cause, "Vérification impossible. Réessayez.")));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    await cancelPhoneChange().catch(() => undefined);
    setBusy(false);
    onChanged();
    onClose();
  }

  if (step.step === "done") {
    return (
      <Sheet title={t("Mes coordonnées")} onClose={onClose}>
        <Done icon={<Check size={28} />} title={t("Numéro vérifié")} text={t("Votre nouveau numéro est enregistré.")}>
          <div className="profile-current-phone" dir="ltr">{profile.phone_country_code} {formatPhone(step.number)}</div>
          <button type="button" className="profile-btn is-primary" onClick={onClose}>{t("Terminé")}</button>
        </Done>
      </Sheet>
    );
  }

  if (step.step === "code") {
    return (
      <Sheet title={t("Vérification du téléphone")} onClose={onClose}>
        <FormIntro icon={<ShieldCheck size={22} />} title={t("Confirmez votre numéro")} text={t("Saisissez le code de vérification.")} />
        <div className="profile-current-phone" dir="ltr">{profile.phone_country_code} {formatPhone(step.number)}</div>
        {!SMS_SERVICE_READY && (
          <div className="profile-note is-warm"><MessageSquareText size={15} aria-hidden="true" />
            <span>{t("Mode démo : l’envoi des SMS arrive bientôt. En attendant, saisissez le code {code}.", { code: DEMO_CODE })}</span>
          </div>
        )}
        <div className="profile-note">{t(step.mode === "pending"
          ? "Votre numéro enregistré reste inchangé jusqu’à la confirmation."
          : "Votre nouveau numéro sera vérifié dès la confirmation du code.")}</div>
        <form onSubmit={submitCode} noValidate>
          <label htmlFor="pf-phone-code">{t("Code de vérification")}</label>
          <input id="pf-phone-code" className="profile-code-input" inputMode="numeric" maxLength={PHONE_CODE_LENGTH} autoComplete="one-time-code"
            placeholder="••••••" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, PHONE_CODE_LENGTH))} required />
          <FormMessage error={error} />
          <button type="submit" className="profile-btn is-primary" disabled={busy}><Busy busy={busy} />{t("Confirmer le numéro")}<Check size={17} aria-hidden="true" /></button>
          <button type="button" className="profile-btn is-outline" onClick={() => { setError(null); setStep({ step: "number" }); }}>{t("Modifier le numéro saisi")}</button>
          {step.mode === "pending" && <button type="button" className="pv2-logout" onClick={cancel} disabled={busy}>{t("Annuler la modification")}</button>}
        </form>
      </Sheet>
    );
  }

  const verified = profile.is_phone_verified;
  return (
    <Sheet title={t("Mes coordonnées")} onClose={onClose}>
      <FormIntro icon={<Phone size={22} />} title={t("Modifier mon numéro")} text={t("Vérifiez votre nouveau numéro avant son activation.")} />
      <span className="profile-sheet-label">{t("Numéro actuel")}</span>
      <div className="profile-current-phone" dir="ltr">{displayPhone(profile)}</div>
      <form onSubmit={submitNumber} noValidate>
        <label htmlFor="pf-new-phone">{t("Nouveau numéro")}</label>
        <div className="profile-phone-input" dir="ltr">
          <span>{profile.phone_country_code}</span>
          <input id="pf-new-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="XX XXX XXX" required
            value={value} onChange={(event) => setValue(formatPhone(event.target.value))} />
        </div>
        <div className="profile-note">{t(verified ? "Votre numéro actuel reste vérifié jusqu’à la validation du nouveau." : "Le nouveau numéro ne sera vérifié qu’après confirmation.")}</div>
        <FormMessage error={error} />
        <button type="submit" className="profile-btn is-primary" disabled={busy}><Busy busy={busy} />{t("Vérifier mon numéro")}<ArrowRight size={17} aria-hidden="true" className="ad-flip" /></button>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// E-mail
// ---------------------------------------------------------------------------
type EmailStep = { step: "address" } | { step: "code"; address: string } | { step: "done"; address: string };

export function EmailSheet({ profile, pending, onClose, onChanged }: {
  profile: StudentProfile; pending: { address: string } | null; onClose: () => void; onChanged: () => void;
}) {
  const t = useT();
  const [step, setStep] = useState<EmailStep>(pending ? { step: "code", address: pending.address } : { step: "address" });
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(address: string) {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await sendEmailChangeCode(address);
      setCode("");
      setStep({ step: "code", address });
      setStatus(t("Un code a été envoyé à {email}.", { email: address }));
    } catch (cause) {
      setError(t(errorText(cause, "Une erreur est survenue. Réessayez.")));
    } finally {
      setBusy(false);
    }
  }

  async function submitAddress(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = normalizeEmail(value);
    if (!isValidEmail(address)) return setError(t("Saisissez une adresse e-mail valide."));
    if (address === normalizeEmail(profile.email ?? "")) return setError(t("Choisissez une adresse différente."));
    await send(address);
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    if (busy || step.step !== "code") return;
    if (code.length !== 6) return setError(t("Saisissez les {n} chiffres du code.", { n: 6 }));
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const address = await confirmEmailChange(code);
      setStep({ step: "done", address: address ?? step.address });
      onChanged();
    } catch (cause) {
      setError(t(errorText(cause, "Vérification impossible. Réessayez.")));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    await cancelEmailChange();
    setBusy(false);
    onChanged();
    onClose();
  }

  if (step.step === "done") {
    return (
      <Sheet title={t("Mes coordonnées")} onClose={onClose}>
        <Done icon={<Check size={28} />} title={t("Adresse e-mail vérifiée")} text={t("Votre nouvelle adresse est enregistrée. Utilisez-la pour vous connecter.")}>
          <div className="profile-current-phone">{step.address}</div>
          <button type="button" className="profile-btn is-primary" onClick={onClose}>{t("Terminé")}</button>
        </Done>
      </Sheet>
    );
  }

  if (step.step === "code") {
    return (
      <Sheet title={t("Vérification de l’adresse e-mail")} onClose={onClose}>
        <FormIntro icon={<ShieldCheck size={22} />} title={t("Confirmez votre adresse")} text={t("Saisissez le code de vérification.")} />
        <div className="profile-current-phone">{step.address}</div>
        <div className="profile-note">{t("Le code a été envoyé à cette adresse. Votre adresse enregistrée reste inchangée jusqu’à la confirmation.")}</div>
        <form onSubmit={submitCode} noValidate>
          <label htmlFor="pf-email-code">{t("Code de vérification")}</label>
          <input id="pf-email-code" className="profile-code-input" inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="••••••" required
            value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
          <FormMessage error={error} status={status} />
          <button type="submit" className="profile-btn is-primary" disabled={busy}><Busy busy={busy} />{t("Confirmer l’adresse")}<Check size={17} aria-hidden="true" /></button>
          <button type="button" className="profile-btn is-outline" onClick={() => send(step.address)} disabled={busy}>{t("Renvoyer le code")}</button>
          <button type="button" className="profile-btn is-outline" onClick={() => { setError(null); setStatus(null); setStep({ step: "address" }); }}>{t("Modifier l’adresse saisie")}</button>
          <button type="button" className="pv2-logout" onClick={cancel} disabled={busy}>{t("Annuler la modification")}</button>
        </form>
      </Sheet>
    );
  }

  return (
    <Sheet title={t("Mes coordonnées")} onClose={onClose}>
      <FormIntro icon={<Mail size={22} />} title={t("Modifier mon adresse e-mail")} text={t("Confirmez votre nouvelle adresse avant son activation.")} />
      <span className="profile-sheet-label">{t("Adresse actuelle")}</span>
      <div className="profile-current-phone">{profile.email ?? "—"}</div>
      <form onSubmit={submitAddress} noValidate>
        <label htmlFor="pf-new-email">{t("Nouvelle adresse e-mail")}</label>
        <input id="pf-new-email" type="email" required maxLength={120} autoComplete="email" placeholder="prenom@example.com" dir="ltr"
          value={value} onChange={(event) => setValue(event.target.value)} />
        <div className="profile-note">{t("Un code de vérification sera envoyé à la nouvelle adresse. Votre adresse actuelle reste valide jusqu’à la confirmation.")}</div>
        <FormMessage error={error} />
        <button type="submit" className="profile-btn is-primary" disabled={busy}><Busy busy={busy} />{t("Vérifier mon adresse")}<ArrowRight size={17} aria-hidden="true" className="ad-flip" /></button>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Choix e-mail / téléphone
// ---------------------------------------------------------------------------
export function ContactChoiceSheet({ profile, onClose, onPick }: { profile: StudentProfile; onClose: () => void; onPick: (kind: "email" | "phone") => void }) {
  const t = useT();
  return (
    <Sheet title={t("Modifier mes coordonnées")} onClose={onClose}>
      <FormIntro icon={<Phone size={22} />} title={t("Que souhaitez-vous modifier ?")} text={t("Vos coordonnées actuelles restent valides jusqu’à la vérification de vos nouvelles coordonnées.")} />
      <button type="button" className="pv4-choice" onClick={() => onPick("email")}>
        <span className="pv4-icon" aria-hidden="true"><Mail size={21} /></span>
        <div><strong>{t("Modifier mon adresse e-mail")}</strong><small>{profile.email ?? "—"}</small></div>
        <ChevronRight size={16} aria-hidden="true" className="ad-flip" />
      </button>
      <button type="button" className="pv4-choice" onClick={() => onPick("phone")}>
        <span className="pv4-icon" aria-hidden="true"><Phone size={21} /></span>
        <div><strong>{t("Modifier mon numéro de téléphone")}</strong><small dir="ltr">{displayPhone(profile)}</small></div>
        <ChevronRight size={16} aria-hidden="true" className="ad-flip" />
      </button>
      <button type="button" className="profile-btn is-outline" onClick={onClose}>{t("Annuler")}</button>
    </Sheet>
  );
}
