"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Loader2, Lock, Mail } from "lucide-react";
import { GENDER_OPTIONS, PASSWORD_MIN_LENGTH, formatPhone, isValidPhone, normalizePhone, type Gender } from "@/features/auth/application/credentials";
import { PasswordField } from "@/features/auth/presentation/PasswordField";
import { FacultyPicker } from "./FacultyPicker";
import { CHANNEL_LABELS, changePassword, loadProfile, loadUniversities, updateProfile, type StudentProfile, type University } from "../application/profile";

type Status = { kind: "ok" | "error"; text: string } | null;

function InfoForm({ profile, universities, onSaved }: { profile: StudentProfile; universities: University[]; onSaved: (profile: StudentProfile) => void }) {
  const [firstName, setFirstName] = useState(profile.first_name);
  const [lastName, setLastName] = useState(profile.last_name);
  const [phone, setPhone] = useState(formatPhone(profile.phone_number ?? ""));
  const [gender, setGender] = useState<Gender | null>(profile.gender);
  const [channel, setChannel] = useState(profile.preferred_channel);
  const [universityId, setUniversityId] = useState(profile.university_id ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const phoneChanged = normalizePhone(phone) !== (profile.phone_number ?? "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (firstName.trim().length < 2) next.firstName = "Prénom obligatoire.";
    if (lastName.trim().length < 2) next.lastName = "Nom obligatoire.";
    if (!isValidPhone(phone)) next.phone = "Numéro tunisien à 8 chiffres.";
    setErrors(next);
    setStatus(null);
    if (Object.keys(next).length || busy) return;
    setBusy(true);
    try {
      await updateProfile({ firstName: firstName.trim(), lastName: lastName.trim(), phone: normalizePhone(phone), gender, channel, universityId: universityId || null });
      onSaved({ ...profile, first_name: firstName.trim(), last_name: lastName.trim(), phone_number: normalizePhone(phone), gender, preferred_channel: channel,
        university_id: universityId || null, is_phone_verified: phoneChanged ? false : profile.is_phone_verified });
      setStatus({ kind: "ok", text: "Modifications enregistrées." });
    } catch (cause) {
      setStatus({ kind: "error", text: cause instanceof Error ? cause.message : "Enregistrement impossible. Réessaie." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pf-card pf-form" onSubmit={submit} noValidate>
      <h2 className="pf-card-title">Informations personnelles</h2>

      <label className="pf-field">
        <span>E-mail</span>
        <span className="pf-locked-input"><Mail size={16} aria-hidden="true" />{profile.email ?? "—"}<Lock size={14} aria-hidden="true" /></span>
        <small>L’e-mail du compte ne peut pas être modifié.</small>
      </label>

      <div className="pf-grid">
        <label className="pf-field">
          <span>Prénom</span>
          <input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" aria-invalid={Boolean(errors.firstName)} />
          {errors.firstName && <small role="alert" className="is-error">{errors.firstName}</small>}
        </label>
        <label className="pf-field">
          <span>Nom</span>
          <input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" aria-invalid={Boolean(errors.lastName)} />
          {errors.lastName && <small role="alert" className="is-error">{errors.lastName}</small>}
        </label>
      </div>

      <label className="pf-field">
        <span>Téléphone</span>
        <span className="pf-phone"><b>{profile.phone_country_code}</b>
          <input value={phone} onChange={(event) => setPhone(formatPhone(event.target.value))} inputMode="numeric" autoComplete="tel-national" placeholder="20 123 456" aria-invalid={Boolean(errors.phone)} />
        </span>
        {errors.phone ? <small role="alert" className="is-error">{errors.phone}</small> : phoneChanged && <small>Le nouveau numéro devra être vérifié.</small>}
      </label>

      <fieldset className="pf-field pf-choices">
        <legend>Genre</legend>
        {GENDER_OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={gender === option.value} onClick={() => setGender(option.value)}>{option.label}</button>
        ))}
      </fieldset>

      <fieldset className="pf-field pf-choices">
        <legend>Être contacté par</legend>
        {(Object.keys(CHANNEL_LABELS) as StudentProfile["preferred_channel"][]).map((value) => (
          <button key={value} type="button" aria-pressed={channel === value} onClick={() => setChannel(value)}>{CHANNEL_LABELS[value]}</button>
        ))}
      </fieldset>

      <FacultyPicker universities={universities} value={universityId} onChange={setUniversityId} />
      {(() => {
        const chosen = universities.find((item) => item.id === universityId);
        if (!chosen?.is_partner) return null;
        return (
          <p className="mh-notice tone-sand partner-notice">
            <span aria-hidden="true">★</span>
            <span><strong>{chosen.name} est partenaire d’AlmaDwell</strong> : −{Number(chosen.partner_discount_pct)} % sur ton loyer pendant {chosen.partner_discount_months} mois, une fois ta faculté vérifiée.</span>
          </p>
        );
      })()}

      {status && <p role={status.kind === "error" ? "alert" : "status"} className={`pf-status is-${status.kind}`}>{status.kind === "ok" && <Check size={16} aria-hidden="true" />}{status.text}</p>}
      <button type="submit" className="primary-button pf-submit" disabled={busy}>
        {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Enregistrer
      </button>
    </form>
  );
}

function PasswordForm({ email }: { email: string | null }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus(null);
    if (!email) return setStatus({ kind: "error", text: "Aucun e-mail sur ce compte." });
    if (next.length < PASSWORD_MIN_LENGTH) return setStatus({ kind: "error", text: `Le nouveau mot de passe doit compter au moins ${PASSWORD_MIN_LENGTH} caractères.` });
    if (next !== confirm) return setStatus({ kind: "error", text: "Les deux mots de passe ne correspondent pas." });
    setBusy(true);
    try {
      await changePassword(email, current, next);
      setCurrent(""); setNext(""); setConfirm("");
      setStatus({ kind: "ok", text: "Mot de passe modifié." });
    } catch (cause) {
      setStatus({ kind: "error", text: cause instanceof Error ? cause.message : "Impossible de changer le mot de passe." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pf-card pf-form" onSubmit={submit} noValidate>
      <h2 className="pf-card-title">Mot de passe</h2>
      <PasswordField label="Mot de passe actuel" name="current-password" value={current} onChange={setCurrent} autoComplete="current-password" placeholder="Ton mot de passe actuel" />
      <PasswordField label="Nouveau mot de passe" name="new-password" value={next} onChange={setNext} autoComplete="new-password" placeholder={`${PASSWORD_MIN_LENGTH} caractères minimum`} />
      <PasswordField label="Confirmer le nouveau mot de passe" name="confirm-password" value={confirm} onChange={setConfirm} autoComplete="new-password" placeholder="Répète le nouveau mot de passe" />
      {status && <p role={status.kind === "error" ? "alert" : "status"} className={`pf-status is-${status.kind}`}>{status.kind === "ok" && <Check size={16} aria-hidden="true" />}{status.text}</p>}
      <button type="submit" className="secondary-button pf-submit" disabled={busy || !current || !next}>
        {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Changer le mot de passe
      </button>
    </form>
  );
}

export function ProfileSettings() {
  const [profile, setProfile] = useState<StudentProfile | null | "loading" | "error">("loading");
  const [universities, setUniversities] = useState<University[]>([]);

  useEffect(() => {
    let alive = true;
    Promise.all([loadProfile(), loadUniversities()])
      .then(([data, list]) => { if (alive) { setProfile(data); setUniversities(list); } })
      .catch(() => { if (alive) setProfile("error"); });
    return () => { alive = false; };
  }, []);

  if (profile === "loading") return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />Chargement…</p>;
  if (profile === "error") return <div className="empty-state"><p>Impossible de charger tes informations.</p></div>;
  if (!profile) return <div className="empty-state"><p>Connecte-toi pour modifier ton compte.</p><Link href="/auth/login" className="secondary-button">Se connecter</Link></div>;

  return (
    <>
      <InfoForm profile={profile} universities={universities} onSaved={setProfile} />
      <PasswordForm email={profile.email} />
      <p className="mh-notice tone-blue"><Lock size={16} aria-hidden="true" /><span>Chaque modification est enregistrée dans l’historique de ton compte, consultable par l’équipe AlmaDwell.</span></p>
    </>
  );
}
