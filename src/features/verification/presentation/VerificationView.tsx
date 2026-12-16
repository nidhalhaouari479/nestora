"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck, Camera, Check, ChevronRight, Clock3, FileCheck2, GraduationCap, IdCard, Loader2, Mail, MessageSquareText, Phone, ShieldCheck, Upload, XCircle,
} from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import {
  DOCUMENT_LABELS, DOCUMENT_TYPES, PHOTO_TYPES, STATE_LABELS, stateOf, submitVerification, usePhotoUrl, useVerificationStatus, validateDocument,
  type DocumentType, type VerificationKind, type VerificationRequest, type VerificationState, type VerificationStatus,
} from "../application/verification";
import { resendSignupCode } from "@/features/auth/application/otp";
import { saveOnboardingProfile } from "@/features/auth/application/onboarding-storage";
import { loadProfile, type StudentProfile } from "@/features/profile/application/profile";
import { Avatar, initialsOf } from "@/features/profile/presentation/parts";
import { PhoneSheet } from "@/features/profile/presentation/ContactFlows";
import { loadAccountRequests } from "@/features/profile/application/account";
import { DEMO_CODE, PHONE_CODE_LENGTH, PHONE_RESEND_SECONDS, SMS_SERVICE_READY, confirmPhoneCode, sendPhoneCode } from "../application/phone-verification";

// « Ma vérification » (Profil V4 › profile-verify): summary of the required checks, then one card per
// step with the real upload forms. Documents are checked by the AlmaDwell team (back-office).

const STATE_ICONS: Record<VerificationState, ReactNode> = {
  none: <Upload size={14} aria-hidden="true" />,
  pending: <Clock3 size={14} aria-hidden="true" />,
  approved: <BadgeCheck size={14} aria-hidden="true" />,
  rejected: <XCircle size={14} aria-hidden="true" />,
};

// Labels of the prototype (profileReqRows).
const ROW_LABELS: Record<VerificationState, string> = { none: "À fournir", pending: "En cours d’examen", approved: "Vérifié", rejected: "À corriger" };
const ROW_TONES: Record<VerificationState, string> = { none: "warm", pending: "warm", approved: "ok", rejected: "fix" };

function useFormatDay() {
  const locale = useIntlLocale();
  return (iso: string) => new Intl.DateTimeFormat(locale, { timeZone: "Africa/Tunis", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function StateBadge({ state, label }: { state: VerificationState; label?: string }) {
  const t = useT();
  return <span className={`vf-state is-${state}`}>{STATE_ICONS[state]}{t(label ?? STATE_LABELS[state])}</span>;
}

function Step({ id, icon, title, requirement, state, stateLabel, children }: {
  id: string; icon: ReactNode; title: string; requirement?: string; state: VerificationState; stateLabel?: string; children: ReactNode;
}) {
  const t = useT();
  return (
    <section id={id} className={`pf-card vf-step is-${state}`} aria-labelledby={`${id}-title`}>
      <header className="vf-step-head">
        <span className="vf-step-icon" aria-hidden="true">{icon}</span>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <small className={requirement ? "vf-required" : undefined}>{t(requirement ?? "Facultatif")}</small>
        </div>
        <StateBadge state={state} label={stateLabel} />
      </header>
      {children}
    </section>
  );
}

// Last decision of the team: date + reason of a refusal or of a requested correction.
function Review({ request }: { request: VerificationRequest | null }) {
  const t = useT();
  const formatDay = useFormatDay();
  if (!request) return null;
  if (request.status === "pending") {
    return <p className="mh-notice tone-blue"><Clock3 size={16} aria-hidden="true" /><span>{t("Envoyé le {date} · l’équipe AlmaDwell vérifie votre document.", { date: formatDay(request.submitted_at) })}</span></p>;
  }
  if (request.status === "rejected") {
    return (
      <p className="mh-notice tone-alert"><XCircle size={16} aria-hidden="true" />
        <span>
          <strong>{request.reviewed_at ? t("Correction demandée le {date}.", { date: formatDay(request.reviewed_at) }) : t("Correction demandée.")}</strong>{" "}
          {request.review_note ?? ""} {t("Envoyez un nouveau document ci-dessous.")}
        </span>
      </p>
    );
  }
  return <p className="mh-notice tone-teal"><BadgeCheck size={16} aria-hidden="true" /><span>{request.reviewed_at ? t("Vérifié le {date}.", { date: formatDay(request.reviewed_at) }) : t("Vérifié")}</span></p>;
}

function FilePick({ label, hint, file, accept, error, onPick }: { label: string; hint: string; file: File | null; accept: string[]; error?: string; onPick: (file: File | null) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="booking-proof">
        <span className="booking-proof-icon">{file ? <FileCheck2 size={24} aria-hidden="true" /> : <Upload size={24} aria-hidden="true" />}</span>
        <p><strong>{label}</strong><span>{file ? file.name : hint}</span></p>
        <button type="button" className="booking-proof-button" onClick={() => input.current?.click()}>{t(file ? "Changer" : "Ajouter")}</button>
        <input ref={input} type="file" accept={accept.join(",")} hidden aria-label={label} onChange={(event) => { onPick(event.target.files?.[0] ?? null); event.target.value = ""; }} />
      </div>
      {error && <small role="alert" className="booking-error">{t(error)}</small>}
    </>
  );
}

function Choice<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="vf-choice" role="radiogroup" aria-label={name}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}

// Shared submit state of the three document forms.
function useSubmit(kind: VerificationKind, onSent: () => void) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function send(documentType: DocumentType, number: string | null, files: File[]) {
    setBusy(true);
    setFailure(null);
    try {
      await submitVerification(kind, documentType, number, files);
      onSent();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Envoi impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, failure, send };
}

function SubmitRow({ busy, failure, label = "Envoyer pour vérification" }: { busy: boolean; failure: string | null; label?: string }) {
  const t = useT();
  return (
    <>
      {failure && <p role="alert" className="auth-feedback error">{t(failure)}</p>}
      <button type="submit" className="primary-button vf-submit" disabled={busy}>
        {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{t(label)}
      </button>
    </>
  );
}

function usePicker(setErrors: (update: (current: Record<string, string>) => Record<string, string>) => void) {
  return (setter: (file: File | null) => void, key: string) => (file: File | null) => {
    const error = file ? validateDocument(file) : null;
    setErrors((current) => ({ ...current, [key]: error ?? "" }));
    setter(error ? null : file);
  };
}

// ---------------------------------------------------------------------------
// Identité : CIN (8 chiffres, recto + verso) ou passeport (numéro + page photo)
// ---------------------------------------------------------------------------
function IdentityForm({ onSent }: { onSent: () => void }) {
  const t = useT();
  const [type, setType] = useState<"cin" | "passport">("cin");
  const [number, setNumber] = useState("");
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, failure, send } = useSubmit("identity", onSent);
  const pick = usePicker(setErrors);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const clean = number.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const next: Record<string, string> = {};
    if (type === "cin" && !/^\d{8}$/.test(clean)) next.number = "Le numéro de carte d’identité compte 8 chiffres.";
    if (type === "passport" && !/^[A-Z0-9]{6,12}$/.test(clean)) next.number = "Numéro de passeport : 6 à 12 lettres ou chiffres.";
    if (!front) next.front = type === "cin" ? "Ajoutez le recto de votre carte." : "Ajoutez la page photo de votre passeport.";
    if (type === "cin" && !back) next.back = "Ajoutez le verso de votre carte.";
    setErrors(next);
    if (Object.keys(next).length) return;
    await send(type, clean, type === "cin" ? [front!, back!] : [front!]);
  }

  return (
    <form className="booking-form vf-form" onSubmit={submit} noValidate>
      <Choice name={t("Type de document")} value={type} onChange={(value) => { setType(value); setErrors({}); }}
        options={[{ value: "cin", label: t("Carte d’identité") }, { value: "passport", label: t("Passeport") }]} />
      <label className="booking-field">
        <span>{t(type === "cin" ? "Numéro de carte d’identité (CIN)" : "Numéro de passeport")}</span>
        <input value={number} onChange={(event) => setNumber(type === "cin" ? event.target.value.replace(/\D/g, "").slice(0, 8) : event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
          inputMode={type === "cin" ? "numeric" : "text"} placeholder={type === "cin" ? "12345678" : "X1234567"} autoComplete="off" dir="ltr" aria-invalid={Boolean(errors.number)} />
        {errors.number && <small role="alert">{t(errors.number)}</small>}
      </label>
      <FilePick label={t(type === "cin" ? "Recto de la carte" : "Page photo du passeport")} hint={t("Photo nette ou PDF · 10 Mo max.")}
        file={front} accept={DOCUMENT_TYPES} error={errors.front} onPick={pick(setFront, "front")} />
      {type === "cin" && (
        <FilePick label={t("Verso de la carte")} hint={t("Photo nette ou PDF · 10 Mo max.")} file={back} accept={DOCUMENT_TYPES} error={errors.back} onPick={pick(setBack, "back")} />
      )}
      <p className="vf-hint">{t("Votre document est privé : seule l’équipe AlmaDwell le consulte pour vérifier votre identité.")}</p>
      <SubmitRow busy={busy} failure={failure} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Faculté : attestation d'inscription ou carte étudiant
// ---------------------------------------------------------------------------
function FacultyForm({ universityName, onSent }: { universityName: string | null; onSent: () => void }) {
  const t = useT();
  const [type, setType] = useState<"enrollment_certificate" | "student_card">("enrollment_certificate");
  const [main, setMain] = useState<File | null>(null);
  const [extra, setExtra] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, failure, send } = useSubmit("faculty", onSent);
  const pick = usePicker(setErrors);

  if (!universityName) {
    return (
      <div className="vf-empty">
        <p>{t("Choisissez d’abord votre établissement dans Mes informations, puis revenez envoyer votre justificatif.")}</p>
        <Link href="/profil/informations" className="secondary-button">{t("Choisir mon établissement")}</Link>
      </div>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!main) {
      setErrors({ main: "Ajoutez votre document." });
      return;
    }
    await send(type, null, extra ? [main, extra] : [main]);
  }

  return (
    <form className="booking-form vf-form" onSubmit={submit} noValidate>
      <p className="vf-faculty"><GraduationCap size={16} aria-hidden="true" /><span>{universityName}</span><Link href="/profil/informations" className="text-button">{t("Modifier")}</Link></p>
      <Choice name={t("Justificatif")} value={type} onChange={setType}
        options={[{ value: "enrollment_certificate", label: t("Attestation d’inscription") }, { value: "student_card", label: t("Carte étudiant") }]} />
      <FilePick label={t(type === "student_card" ? "Recto de la carte étudiant" : "Attestation d’inscription")} hint={t("De l’année en cours · photo ou PDF.")}
        file={main} accept={DOCUMENT_TYPES} error={errors.main} onPick={pick(setMain, "main")} />
      {type === "student_card" && (
        <FilePick label={t("Verso (facultatif)")} hint={t("Si des informations figurent au dos.")} file={extra} accept={DOCUMENT_TYPES} error={errors.extra} onPick={pick(setExtra, "extra")} />
      )}
      <SubmitRow busy={busy} failure={failure} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Photo de profil (facultative)
// ---------------------------------------------------------------------------
function PhotoForm({ onSent }: { onSent: () => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy, failure, send } = useSubmit("photo", onSent);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(next: File | undefined) {
    if (!next) return;
    const problem = validateDocument(next, true);
    setError(problem);
    if (!problem) setFile(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) {
      if (!file) setError("Choisissez une photo.");
      return;
    }
    await send("photo", null, [file]);
  }

  return (
    <form className="booking-form vf-form" onSubmit={submit} noValidate>
      <div className="vf-photo-pick">
        <button type="button" className="vf-photo-preview" onClick={() => input.current?.click()} aria-label={t("Choisir une image")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview (object URL) */}
          {preview ? <img src={preview} alt="" /> : <Camera size={28} aria-hidden="true" />}
        </button>
        <p><strong>{t("Une photo de vous, visage bien visible")}</strong><span>{t("JPG, PNG ou WEBP · 10 Mo max. La photo est facultative et ne modifie pas votre statut de vérification.")}</span></p>
        <input ref={input} type="file" accept={PHOTO_TYPES.join(",")} hidden aria-label={t("Choisir une image")} onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
      {error && <small role="alert" className="booking-error">{t(error)}</small>}
      <SubmitRow busy={busy} failure={failure} label="Envoyer ma photo" />
    </form>
  );
}

// ---------------------------------------------------------------------------
// E-mail : même code que l'inscription (écran /verify), puis retour ici
// ---------------------------------------------------------------------------
function EmailStep({ address }: { address: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setFailure(null);
    const result = await resendSignupCode(address);
    if (!result.ok) {
      setFailure(result.message);
      setBusy(false);
      return;
    }
    saveOnboardingProfile({ firstName: "", lastName: "", email: address, codeLength: result.codeLength, returnTo: "/profil/verification#email" });
    router.push("/verify");
  }

  return (
    <div className="vf-form">
      <p className="vf-faculty"><Mail size={16} aria-hidden="true" /><span>{address}</span></p>
      {failure && <p role="alert" className="auth-feedback error">{t(failure)}</p>}
      <button type="button" className="primary-button vf-submit" onClick={send} disabled={busy}>
        {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{t("Recevoir un code par e-mail")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Téléphone : code SMS (service pas encore branché, voir phone-verification.ts)
// ---------------------------------------------------------------------------
// « Modifier » / « Ajouter mon numéro » open the same sheet as Sécurité du compte, here on the page.
function usePhoneChange(onChanged: () => void) {
  const router = useRouter();
  const [sheet, setSheet] = useState<{ profile: StudentProfile; pending: { number: string } | null } | null>(null);
  const [opening, setOpening] = useState(false);
  const changed = useRef(false);

  async function open() {
    if (opening) return;
    setOpening(true);
    try {
      const [profile, requests] = await Promise.all([loadProfile(), loadAccountRequests().catch(() => null)]);
      if (!profile) throw new Error("anonymous");
      changed.current = false;
      setSheet({ profile, pending: requests?.phone_change ?? null });
    } catch {
      router.push("/profil/securite");
    } finally {
      setOpening(false);
    }
  }

  // The verification status is reloaded when the sheet closes, so its success screen stays visible.
  function close() {
    setSheet(null);
    if (changed.current) onChanged();
  }

  const node = sheet ? <PhoneSheet profile={sheet.profile} pending={sheet.pending} onClose={close} onChanged={() => { changed.current = true; }} /> : null;
  return { open, opening, node };
}

function PhoneStep({ phone, onVerified }: { phone: VerificationStatus["phone"]; onVerified: () => void }) {
  const t = useT();
  const phoneChange = usePhoneChange(onVerified);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!sentAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sentAt]);

  if (!phone.number) {
    return (
      <div className="vf-empty">
        <p>{t("Ajoutez votre numéro de téléphone dans Sécurité du compte pour le vérifier.")}</p>
        <button type="button" className="secondary-button" onClick={phoneChange.open} disabled={phoneChange.opening}>
          {phoneChange.opening && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{t("Ajouter mon numéro")}
        </button>
        {phoneChange.node}
      </div>
    );
  }

  const wait = sentAt ? Math.max(PHONE_RESEND_SECONDS - Math.floor((now - sentAt) / 1000), 0) : 0;

  async function send() {
    setBusy(true);
    setFailure(null);
    try {
      const result = await sendPhoneCode(phone.number!);
      setSentAt(result.sentAt);
      setNow(Date.now());
      setCode("");
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Envoi du SMS impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (code.length !== PHONE_CODE_LENGTH) {
      setFailure(t("Saisissez les {n} chiffres du code.", { n: PHONE_CODE_LENGTH }));
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      if (await confirmPhoneCode(code)) onVerified();
      else setFailure("Code incorrect. Vérifiez le SMS ou demandez un nouveau code.");
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Vérification impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vf-form">
      <p className="vf-faculty"><Phone size={16} aria-hidden="true" /><span dir="ltr">{phone.number}</span>
        <button type="button" className="text-button" onClick={phoneChange.open} disabled={phoneChange.opening}>
          {phoneChange.opening ? <Loader2 className="spin-icon" size={15} aria-hidden="true" /> : t("Modifier")}
        </button>
      </p>
      {phoneChange.node}
      {!SMS_SERVICE_READY && (
        <p className="mh-notice tone-sand"><MessageSquareText size={16} aria-hidden="true" />
          <span>{t("Mode démo : l’envoi des SMS arrive bientôt. En attendant, saisissez le code {code}.", { code: DEMO_CODE })}</span>
        </p>
      )}
      {sentAt === null ? (
        <button type="button" className="primary-button vf-submit" onClick={send} disabled={busy}>
          {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{t("Recevoir un code par SMS")}
        </button>
      ) : (
        <form className="booking-form" onSubmit={confirm} noValidate>
          <label className="booking-field">
            <span>{t("Code reçu par SMS")}</span>
            <input className="booking-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, PHONE_CODE_LENGTH))}
              inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" dir="ltr" aria-invalid={Boolean(failure)} />
          </label>
          {failure && <p role="alert" className="auth-feedback error">{t(failure)}</p>}
          <button type="submit" className="primary-button vf-submit" disabled={busy}>
            {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{t("Vérifier le code")}
          </button>
          <button type="button" className="text-button vf-resend" onClick={send} disabled={busy || wait > 0}>
            {wait > 0 ? t("Renvoyer le code dans {n} s", { n: wait }) : t("Renvoyer le code")}
          </button>
        </form>
      )}
      {sentAt === null && failure && <p role="alert" className="auth-feedback error">{t(failure)}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Résumé (profileIdentity(false) + « Éléments de vérification »)
// ---------------------------------------------------------------------------
function Summary({ status, profile }: { status: VerificationStatus; profile: StudentProfile | null }) {
  const t = useT();
  const identity = stateOf(status.identity);
  const phone: VerificationState = status.phone.verified ? "approved" : "none";
  const faculty = stateOf(status.faculty);
  const required = [identity, phone];
  const overall = required.includes("rejected") ? "fix" : required.includes("none") ? "missing" : required.includes("pending") ? "pending" : "ok";
  const badge = { ok: ["Profil vérifié", ""], missing: ["À compléter", "warm"], pending: ["Vérification en cours", "warm"], fix: ["Correction requise", "fix"] }[overall];
  const name = profile ? `${profile.first_name} ${profile.last_name}`.trim() : "";
  const rows: { id: string; icon: ReactNode; title: string; state: VerificationState; label?: string }[] = [
    { id: "identity", icon: <IdCard size={19} aria-hidden="true" />, title: "Pièce d’identité", state: identity },
    { id: "phone", icon: <Phone size={19} aria-hidden="true" />, title: "Téléphone", state: phone, label: phone === "approved" ? "Vérifié" : "À vérifier" },
    ...(faculty !== "none" || status.partner ? [{ id: "faculty", icon: <GraduationCap size={19} aria-hidden="true" />, title: "Justificatif étudiant", state: faculty, label: faculty === "none" ? "Si requis" : undefined }] : []),
  ];

  return (
    <>
      <div className="profile-id">
        <Avatar initials={profile ? initialsOf(profile.first_name, profile.last_name) : "AD"} photoPath={status.photo_path} />
        <div className="profile-identity">
          <h2>{name || t("Étudiant")}</h2>
          <div className="profile-school"><GraduationCap size={15} aria-hidden="true" />{status.university_name ?? t("Établissement à renseigner")}</div>
          <span className={`profile-status ${badge[1]}`}>{overall === "ok" ? <Check size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}{t(badge[0])}</span>
        </div>
      </div>
      <div className="profile-detail-card">
        <div className="profile-detail-head"><ShieldCheck size={18} aria-hidden="true" /><strong>{t("Éléments de vérification")}</strong></div>
        <div className="profile-vlist">
          {rows.map((row) => (
            <a key={row.id} href={`#${row.id}`} className="profile-vrow">
              {row.icon}
              <span>{t(row.title)}</span>
              <small className={row.label === "Si requis" ? "" : ROW_TONES[row.state]}>{t(row.label ?? ROW_LABELS[row.state])}</small>
              <ChevronRight size={14} aria-hidden="true" className="ad-flip" />
            </a>
          ))}
        </div>
      </div>
      <div className="profile-note">{t("La photo est facultative. Chaque document est contrôlé par l’équipe AlmaDwell ; vous recevez une notification après chaque décision.")}</div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Écran
// ---------------------------------------------------------------------------
export function VerificationView() {
  const t = useT();
  const { state, refresh } = useVerificationStatus();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [replacing, setReplacing] = useState<Partial<Record<VerificationKind, boolean>>>({});
  const [sent, setSent] = useState<VerificationKind | null>(null);

  useEffect(() => {
    let alive = true;
    loadProfile().then((value) => { if (alive) setProfile(value); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (state.status !== "ready" || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [state.status]);

  if (state.status === "loading") return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />{t("Chargement…")}</p>;
  if (state.status === "anonymous") {
    return <div className="empty-state"><p>{t("Connectez-vous pour vérifier votre profil.")}</p><Link href="/auth" className="secondary-button">{t("Se connecter")}</Link></div>;
  }
  if (state.status === "error") {
    return <div className="empty-state"><p>{t("La vérification du profil est indisponible pour le moment.")}</p><button type="button" className="secondary-button" onClick={refresh}>{t("Réessayer")}</button></div>;
  }

  const status = state.value;
  const onSent = (kind: VerificationKind) => () => {
    setReplacing((current) => ({ ...current, [kind]: false }));
    setSent(kind);
    refresh();
  };
  // A form is shown when nothing usable was sent, after a refusal, or when the student asks to replace.
  const showForm = (kind: VerificationKind) => {
    const current = stateOf(status[kind]);
    return current === "none" || current === "rejected" || Boolean(replacing[kind]);
  };
  const replaceButton = (kind: VerificationKind, label: string) => (
    <button type="button" className="text-button vf-replace" onClick={() => setReplacing((current) => ({ ...current, [kind]: true }))}>{t(label)}</button>
  );
  const phoneState: VerificationState = status.phone.verified ? "approved" : "none";

  return (
    <>
      <Summary status={status} profile={profile} />

      {sent && <p className="mh-notice tone-teal" role="status"><Check size={16} aria-hidden="true" /><span>{t("Document envoyé. Vous recevrez une notification après la vérification.")}</span></p>}

      <Step id="identity" icon={<IdCard size={22} />} title={t("Pièce d’identité")} requirement="Obligatoire pour visiter ou louer" state={stateOf(status.identity)}>
        <p className="vf-text">{t("Carte d’identité (numéro + recto et verso) ou passeport (numéro + page photo). Nécessaire pour demander une visite ou louer un logement.")}</p>
        <Review request={status.identity} />
        {status.identity && status.identity.status !== "rejected" && (
          <p className="vf-meta">{t(DOCUMENT_LABELS[status.identity.document_type])} · n° {status.identity.document_number}</p>
        )}
        {showForm("identity") ? <IdentityForm onSent={onSent("identity")} />
          : status.identity?.status === "pending" && replaceButton("identity", "Remplacer le document envoyé")}
      </Step>

      <Step id="phone" icon={<Phone size={22} />} title={t("Téléphone")} requirement="Vérification obligatoire" state={phoneState}>
        <p className="vf-text">{t("Un code envoyé par SMS confirme que ce numéro est bien le vôtre.")}</p>
        {status.phone.verified
          ? <p className="mh-notice tone-teal"><BadgeCheck size={16} aria-hidden="true" /><span>{t("{phone} est vérifié.", { phone: status.phone.number ?? "" })}</span></p>
          : <PhoneStep phone={status.phone} onVerified={refresh} />}
      </Step>

      {status.email && (
        <Step id="email" icon={<Mail size={22} />} title={t("Adresse e-mail")} state={status.email.verified ? "approved" : "none"}>
          <p className="vf-text">{t("Un code envoyé par e-mail confirme que cette adresse est bien la vôtre.")}</p>
          {status.email.verified
            ? <p className="mh-notice tone-teal"><BadgeCheck size={16} aria-hidden="true" /><span>{t("{email} est vérifiée.", { email: status.email.address ?? "" })}</span></p>
            : status.email.address
              ? <EmailStep address={status.email.address} />
              : <p className="vf-text">{t("Aucune adresse e-mail sur ce compte.")}</p>}
        </Step>
      )}

      <Step id="faculty" icon={<GraduationCap size={22} />} title={t("Justificatif étudiant")} state={stateOf(status.faculty)}>
        <p className="vf-text">{t("Attestation d’inscription ou carte étudiant de l’année en cours.")}</p>
        {status.partner && (
          <p className={`mh-notice ${status.partner.eligible ? "tone-teal" : "tone-sand"} partner-notice`}>
            <span aria-hidden="true">★</span>
            <span>
              {t("{name} est partenaire d’AlmaDwell : −{pct} % sur votre loyer pendant {months} mois, une fois votre faculté vérifiée.", {
                name: status.university_name ?? t("Votre faculté"), pct: Number(status.partner.discount_pct), months: Number(status.partner.discount_months),
              })}{" "}
              {t(status.partner.eligible ? "Votre faculté est vérifiée : la réduction s’appliquera à votre prochaine location." : "Vérifiez votre faculté pour en profiter.")}
            </span>
          </p>
        )}
        <Review request={status.faculty} />
        {status.faculty && status.faculty.status !== "rejected" && (
          <p className="vf-meta">{t(DOCUMENT_LABELS[status.faculty.document_type])}{status.faculty.university_name ? ` · ${status.faculty.university_name}` : ""}</p>
        )}
        {showForm("faculty") ? <FacultyForm universityName={status.university_name} onSent={onSent("faculty")} />
          : replaceButton("faculty", status.faculty?.status === "approved" ? "Envoyer un nouveau justificatif" : "Remplacer le document envoyé")}
      </Step>

      <Step id="photo" icon={<Camera size={22} />} title={t("Photo de profil")} state={stateOf(status.photo)}>
        <p className="vf-text">{t("Aide les propriétaires et l’équipe à vous reconnaître lors des visites.")}</p>
        <Review request={status.photo} />
        <CurrentPhoto path={status.photo?.status !== "rejected" ? status.photo?.file_paths[0] ?? null : null} />
        {showForm("photo") ? <PhotoForm onSent={onSent("photo")} /> : replaceButton("photo", "Changer de photo")}
      </Step>
    </>
  );
}

function CurrentPhoto({ path }: { path: string | null }) {
  const t = useT();
  const url = usePhotoUrl(path);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket
  return <img className="vf-current-photo" src={url} alt={t("Ma photo de profil")} />;
}
