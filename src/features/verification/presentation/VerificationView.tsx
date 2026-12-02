"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  BadgeCheck, Camera, Check, Clock3, FileCheck2, GraduationCap, IdCard, Loader2, Mail, MessageSquareText, Phone, Upload, UserRound, XCircle,
} from "lucide-react";
import {
  DOCUMENT_LABELS, DOCUMENT_TYPES, PHOTO_TYPES, STATE_LABELS, stateOf, submitVerification, usePhotoUrl, useVerificationStatus, validateDocument,
  type DocumentType, type VerificationKind, type VerificationRequest, type VerificationState, type VerificationStatus,
} from "../application/verification";
import { resendSignupCode } from "@/features/auth/application/otp";
import { saveOnboardingProfile } from "@/features/auth/application/onboarding-storage";
import { useRouter } from "next/navigation";
import { DEMO_CODE, PHONE_CODE_LENGTH, PHONE_RESEND_SECONDS, SMS_SERVICE_READY, confirmPhoneCode, sendPhoneCode } from "../application/phone-verification";
import { ProgressAvatar } from "./ProgressAvatar";

const STATE_ICONS: Record<VerificationState, ReactNode> = {
  none: <Upload size={14} aria-hidden="true" />,
  pending: <Clock3 size={14} aria-hidden="true" />,
  approved: <BadgeCheck size={14} aria-hidden="true" />,
  rejected: <XCircle size={14} aria-hidden="true" />,
};

function formatDay(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Tunis", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function StateBadge({ state, label }: { state: VerificationState; label?: string }) {
  return <span className={`vf-state is-${state}`}>{STATE_ICONS[state]}{label ?? STATE_LABELS[state]}</span>;
}

function Step({ id, icon, title, required, state, stateLabel, children }: {
  id: string; icon: ReactNode; title: string; required?: boolean; state: VerificationState; stateLabel?: string; children: ReactNode;
}) {
  return (
    <section id={id} className={`pf-card vf-step is-${state}`} aria-labelledby={`${id}-title`}>
      <header className="vf-step-head">
        <span className="vf-step-icon" aria-hidden="true">{icon}</span>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <small className={required ? "vf-required" : undefined}>{required ? "Obligatoire pour visiter ou louer" : "Facultatif"}</small>
        </div>
        <StateBadge state={state} label={stateLabel} />
      </header>
      {children}
    </section>
  );
}

// Last decision of the team: date + reason of a refusal.
function Review({ request }: { request: VerificationRequest | null }) {
  if (!request) return null;
  if (request.status === "pending") {
    return <p className="mh-notice tone-blue"><Clock3 size={16} aria-hidden="true" /><span>Envoyé le {formatDay(request.submitted_at)} · l’équipe Nestora vérifie ton document.</span></p>;
  }
  if (request.status === "rejected") {
    return (
      <p className="mh-notice tone-alert"><XCircle size={16} aria-hidden="true" />
        <span><strong>Document refusé{request.reviewed_at ? ` le ${formatDay(request.reviewed_at)}` : ""}.</strong> {request.review_note ?? ""} Envoie un nouveau document ci-dessous.</span>
      </p>
    );
  }
  return <p className="mh-notice tone-teal"><BadgeCheck size={16} aria-hidden="true" /><span>Vérifié{request.reviewed_at ? ` le ${formatDay(request.reviewed_at)}` : ""}.</span></p>;
}

function FilePick({ label, hint, file, accept, error, onPick }: { label: string; hint: string; file: File | null; accept: string[]; error?: string; onPick: (file: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="booking-proof">
        <span className="booking-proof-icon">{file ? <FileCheck2 size={24} aria-hidden="true" /> : <Upload size={24} aria-hidden="true" />}</span>
        <p><strong>{label}</strong><span>{file ? file.name : hint}</span></p>
        <button type="button" className="booking-proof-button" onClick={() => input.current?.click()}>{file ? "Changer" : "Ajouter"}</button>
        <input ref={input} type="file" accept={accept.join(",")} hidden onChange={(event) => { onPick(event.target.files?.[0] ?? null); event.target.value = ""; }} />
      </div>
      {error && <small role="alert" className="booking-error">{error}</small>}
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
      setFailure(cause instanceof Error ? cause.message : "Envoi impossible. Réessaie.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, failure, send };
}

function SubmitRow({ busy, failure, label = "Envoyer pour vérification" }: { busy: boolean; failure: string | null; label?: string }) {
  return (
    <>
      {failure && <p role="alert" className="auth-feedback error">{failure}</p>}
      <button type="submit" className="primary-button vf-submit" disabled={busy}>
        {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{label}
      </button>
    </>
  );
}

// ---------------------------------------------------------------------------
// Identité : CIN (8 chiffres, recto + verso) ou passeport (numéro + page photo)
// ---------------------------------------------------------------------------
function IdentityForm({ onSent }: { onSent: () => void }) {
  const [type, setType] = useState<"cin" | "passport">("cin");
  const [number, setNumber] = useState("");
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, failure, send } = useSubmit("identity", onSent);

  function pick(setter: (file: File | null) => void, key: string) {
    return (file: File | null) => {
      const error = file ? validateDocument(file) : null;
      setErrors((current) => ({ ...current, [key]: error ?? "" }));
      setter(error ? null : file);
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const clean = number.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const next: Record<string, string> = {};
    if (type === "cin" && !/^\d{8}$/.test(clean)) next.number = "Le numéro de carte d’identité compte 8 chiffres.";
    if (type === "passport" && !/^[A-Z0-9]{6,12}$/.test(clean)) next.number = "Numéro de passeport : 6 à 12 lettres ou chiffres.";
    if (!front) next.front = type === "cin" ? "Ajoute le recto de ta carte." : "Ajoute la page photo de ton passeport.";
    if (type === "cin" && !back) next.back = "Ajoute le verso de ta carte.";
    setErrors(next);
    if (Object.keys(next).length) return;
    await send(type, clean, type === "cin" ? [front!, back!] : [front!]);
  }

  return (
    <form className="booking-form vf-form" onSubmit={submit} noValidate>
      <Choice name="Type de document" value={type} onChange={(value) => { setType(value); setErrors({}); }}
        options={[{ value: "cin", label: "Carte d’identité" }, { value: "passport", label: "Passeport" }]} />
      <label className="booking-field">
        <span>{type === "cin" ? "Numéro de carte d’identité (CIN)" : "Numéro de passeport"}</span>
        <input value={number} onChange={(event) => setNumber(type === "cin" ? event.target.value.replace(/\D/g, "").slice(0, 8) : event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
          inputMode={type === "cin" ? "numeric" : "text"} placeholder={type === "cin" ? "Ex. 12345678" : "Ex. X1234567"} autoComplete="off" aria-invalid={Boolean(errors.number)} />
        {errors.number && <small role="alert">{errors.number}</small>}
      </label>
      <FilePick label={type === "cin" ? "Recto de la carte" : "Page photo du passeport"} hint="Photo nette ou PDF · 10 Mo max."
        file={front} accept={DOCUMENT_TYPES} error={errors.front} onPick={pick(setFront, "front")} />
      {type === "cin" && (
        <FilePick label="Verso de la carte" hint="Photo nette ou PDF · 10 Mo max." file={back} accept={DOCUMENT_TYPES} error={errors.back} onPick={pick(setBack, "back")} />
      )}
      <p className="vf-hint">Ton document est privé : seule l’équipe Nestora le consulte pour vérifier ton identité.</p>
      <SubmitRow busy={busy} failure={failure} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Faculté : attestation d'inscription ou carte étudiant
// ---------------------------------------------------------------------------
function FacultyForm({ universityName, onSent }: { universityName: string | null; onSent: () => void }) {
  const [type, setType] = useState<"enrollment_certificate" | "student_card">("enrollment_certificate");
  const [main, setMain] = useState<File | null>(null);
  const [extra, setExtra] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, failure, send } = useSubmit("faculty", onSent);

  if (!universityName) {
    return (
      <div className="vf-empty">
        <p>Choisis d’abord ta faculté dans les paramètres du compte, puis reviens envoyer ton justificatif.</p>
        <Link href="/profil/parametres" className="secondary-button">Choisir ma faculté</Link>
      </div>
    );
  }

  function pick(setter: (file: File | null) => void, key: string) {
    return (file: File | null) => {
      const error = file ? validateDocument(file) : null;
      setErrors((current) => ({ ...current, [key]: error ?? "" }));
      setter(error ? null : file);
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!main) {
      setErrors({ main: "Ajoute ton document." });
      return;
    }
    await send(type, null, extra ? [main, extra] : [main]);
  }

  return (
    <form className="booking-form vf-form" onSubmit={submit} noValidate>
      <p className="vf-faculty"><GraduationCap size={16} aria-hidden="true" /><span>{universityName}</span><Link href="/profil/parametres" className="text-button">Modifier</Link></p>
      <Choice name="Justificatif" value={type} onChange={setType}
        options={[{ value: "enrollment_certificate", label: "Attestation d’inscription" }, { value: "student_card", label: "Carte étudiant" }]} />
      <FilePick label={type === "student_card" ? "Recto de la carte étudiant" : "Attestation d’inscription"} hint="De l’année en cours · photo ou PDF."
        file={main} accept={DOCUMENT_TYPES} error={errors.main} onPick={pick(setMain, "main")} />
      {type === "student_card" && (
        <FilePick label="Verso (facultatif)" hint="Si des informations figurent au dos." file={extra} accept={DOCUMENT_TYPES} error={errors.extra} onPick={pick(setExtra, "extra")} />
      )}
      <SubmitRow busy={busy} failure={failure} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Photo de profil
// ---------------------------------------------------------------------------
function PhotoForm({ onSent }: { onSent: () => void }) {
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
      if (!file) setError("Choisis une photo.");
      return;
    }
    await send("photo", null, [file]);
  }

  return (
    <form className="booking-form vf-form" onSubmit={submit} noValidate>
      <div className="vf-photo-pick">
        <button type="button" className="vf-photo-preview" onClick={() => input.current?.click()} aria-label="Choisir une photo">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview (object URL) */}
          {preview ? <img src={preview} alt="" /> : <Camera size={28} aria-hidden="true" />}
        </button>
        <p><strong>Une photo de toi, visage bien visible</strong><span>JPG, PNG ou WEBP · 10 Mo max. Elle est visible après validation.</span></p>
        <input ref={input} type="file" accept={PHOTO_TYPES.join(",")} hidden onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
      {error && <small role="alert" className="booking-error">{error}</small>}
      <SubmitRow busy={busy} failure={failure} label="Envoyer ma photo" />
    </form>
  );
}

// ---------------------------------------------------------------------------
// E-mail : même code que l'inscription (écran /verify), puis retour ici
// ---------------------------------------------------------------------------
function EmailStep({ address }: { address: string }) {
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
      {failure && <p role="alert" className="auth-feedback error">{failure}</p>}
      <button type="button" className="primary-button vf-submit" onClick={send} disabled={busy}>
        {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Recevoir un code par e-mail
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Téléphone : code SMS (service pas encore branché, voir phone-verification.ts)
// ---------------------------------------------------------------------------
function PhoneStep({ phone, onVerified }: { phone: VerificationStatus["phone"]; onVerified: () => void }) {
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
        <p>Ajoute ton numéro de téléphone dans les paramètres du compte pour le vérifier.</p>
        <Link href="/profil/parametres" className="secondary-button">Ajouter mon numéro</Link>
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
      setFailure(`Saisis les ${PHONE_CODE_LENGTH} chiffres reçus par SMS.`);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      if (await confirmPhoneCode(code)) onVerified();
      else setFailure("Code incorrect. Vérifie le SMS ou demande un nouveau code.");
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Vérification impossible. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vf-form">
      <p className="vf-faculty"><Phone size={16} aria-hidden="true" /><span>{phone.number}</span><Link href="/profil/parametres" className="text-button">Modifier</Link></p>
      {!SMS_SERVICE_READY && (
        <p className="mh-notice tone-sand"><MessageSquareText size={16} aria-hidden="true" />
          <span><strong>Mode démo :</strong> l’envoi des SMS arrive bientôt. En attendant, saisis le code <strong>{DEMO_CODE}</strong> : ton numéro est vérifié aussitôt.</span>
        </p>
      )}
      {sentAt === null ? (
        <button type="button" className="primary-button vf-submit" onClick={send} disabled={busy}>
          {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Recevoir un code par SMS
        </button>
      ) : (
        <form className="booking-form" onSubmit={confirm} noValidate>
          {!SMS_SERVICE_READY && <p className="vf-demo-code">Code de démonstration : <strong>{DEMO_CODE}</strong></p>}
          <label className="booking-field">
            <span>Code reçu par SMS</span>
            <input className="booking-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, PHONE_CODE_LENGTH))}
              inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" aria-invalid={Boolean(failure)} />
          </label>
          {failure && <p role="alert" className="auth-feedback error">{failure}</p>}
          <button type="submit" className="primary-button vf-submit" disabled={busy}>
            {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Vérifier le code
          </button>
          <button type="button" className="text-button vf-resend" onClick={send} disabled={busy || wait > 0}>
            {wait > 0 ? `Renvoyer le code dans ${wait} s` : "Renvoyer le code"}
          </button>
        </form>
      )}
      {sentAt === null && failure && <p role="alert" className="auth-feedback error">{failure}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Écran
// ---------------------------------------------------------------------------
export function VerificationView() {
  const { state, refresh } = useVerificationStatus();
  const [replacing, setReplacing] = useState<Partial<Record<VerificationKind, boolean>>>({});
  const [sent, setSent] = useState<VerificationKind | null>(null);

  useEffect(() => {
    if (state.status !== "ready" || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [state.status]);

  if (state.status === "loading") return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />Chargement…</p>;
  if (state.status === "anonymous") {
    return <div className="empty-state"><p>Connecte-toi pour vérifier ton profil.</p><Link href="/auth" className="secondary-button">Se connecter</Link></div>;
  }
  if (state.status === "error") {
    return <div className="empty-state"><p>La vérification du profil est indisponible pour le moment.</p><button type="button" className="secondary-button" onClick={refresh}>Réessayer</button></div>;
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
    <button type="button" className="text-button vf-replace" onClick={() => setReplacing((current) => ({ ...current, [kind]: true }))}>{label}</button>
  );
  const percent = Math.round((status.done / status.total) * 100);
  const phoneState: VerificationState = status.phone.verified ? "approved" : "none";

  return (
    <>
      <section className="vf-summary" aria-label="Progression">
        <ProgressAvatar initial={<UserRound size={34} />} photoPath={status.photo_path} done={status.done} total={status.total} />
        <div>
          <strong>{status.done === status.total ? "Profil entièrement vérifié" : `Profil vérifié à ${percent} %`}</strong>
          <span>{status.done} étape{status.done > 1 ? "s" : ""} validée{status.done > 1 ? "s" : ""} sur {status.total}. Chaque document est contrôlé par l’équipe Nestora.</span>
        </div>
      </section>

      {sent && <p className="mh-notice tone-teal" role="status"><Check size={16} aria-hidden="true" /><span>Document envoyé. Tu recevras une notification après la vérification.</span></p>}

      <Step id="identity" icon={<IdCard size={22} />} title="Identité" required state={stateOf(status.identity)}>
        <p className="vf-text">Carte d’identité (numéro + recto et verso) ou passeport (numéro + page photo). Nécessaire pour demander une visite ou louer un logement.</p>
        <Review request={status.identity} />
        {status.identity && status.identity.status !== "rejected" && (
          <p className="vf-meta">{DOCUMENT_LABELS[status.identity.document_type]} · n° {status.identity.document_number}</p>
        )}
        {showForm("identity") ? <IdentityForm onSent={onSent("identity")} />
          : status.identity?.status === "pending" && replaceButton("identity", "Remplacer le document envoyé")}
      </Step>

      {status.email && (
        <Step id="email" icon={<Mail size={22} />} title="Adresse e-mail" state={status.email.verified ? "approved" : "none"}>
          <p className="vf-text">Un code envoyé par e-mail confirme que cette adresse est bien la tienne.</p>
          {status.email.verified
            ? <p className="mh-notice tone-teal"><BadgeCheck size={16} aria-hidden="true" /><span>{status.email.address} est vérifiée.</span></p>
            : status.email.address
              ? <EmailStep address={status.email.address} />
              : <p className="vf-text">Aucune adresse e-mail sur ce compte.</p>}
        </Step>
      )}

      <Step id="phone" icon={<Phone size={22} />} title="Numéro de téléphone" state={phoneState}>
        <p className="vf-text">Un code envoyé par SMS confirme que ce numéro est bien le tien.</p>
        {status.phone.verified
          ? <p className="mh-notice tone-teal"><BadgeCheck size={16} aria-hidden="true" /><span>{status.phone.number} est vérifié.</span></p>
          : <PhoneStep phone={status.phone} onVerified={refresh} />}
      </Step>

      <Step id="faculty" icon={<GraduationCap size={22} />} title="Faculté" state={stateOf(status.faculty)}>
        <p className="vf-text">Attestation d’inscription ou carte étudiant de l’année en cours.</p>
        {status.partner && (
          <p className={`mh-notice ${status.partner.eligible ? "tone-teal" : "tone-sand"} partner-notice`}>
            <span aria-hidden="true">★</span>
            <span>
              <strong>{status.university_name ?? "Ta faculté"} est partenaire de Nestora</strong> : −{Number(status.partner.discount_pct)} % sur ton loyer
              pendant {status.partner.discount_months} mois.{" "}
              {status.partner.eligible ? "Ta faculté est vérifiée : la réduction s’appliquera à ta prochaine location." : "Vérifie ta faculté pour en profiter."}
            </span>
          </p>
        )}
        <Review request={status.faculty} />
        {status.faculty && status.faculty.status !== "rejected" && (
          <p className="vf-meta">{DOCUMENT_LABELS[status.faculty.document_type]}{status.faculty.university_name ? ` · ${status.faculty.university_name}` : ""}</p>
        )}
        {showForm("faculty") ? <FacultyForm universityName={status.university_name} onSent={onSent("faculty")} />
          : replaceButton("faculty", status.faculty?.status === "approved" ? "Envoyer un nouveau justificatif" : "Remplacer le document envoyé")}
      </Step>

      <Step id="photo" icon={<Camera size={22} />} title="Photo de profil" state={stateOf(status.photo)}>
        <p className="vf-text">Aide les propriétaires et l’équipe à te reconnaître lors des visites.</p>
        <Review request={status.photo} />
        <CurrentPhoto path={status.photo?.status !== "rejected" ? status.photo?.file_paths[0] ?? null : null} />
        {showForm("photo") ? <PhotoForm onSent={onSent("photo")} /> : replaceButton("photo", "Changer de photo")}
      </Step>
    </>
  );
}

function CurrentPhoto({ path }: { path: string | null }) {
  const url = usePhotoUrl(path);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket
  return <img className="vf-current-photo" src={url} alt="Ma photo de profil" />;
}
