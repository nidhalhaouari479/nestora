"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BadgeCheck, FileText, GraduationCap, Loader2, Phone, UserRound } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { GENDER_OPTIONS, formatPhone, type Gender } from "@/features/auth/application/credentials";
import { stateOf } from "@/features/verification/application/verification";
import { cancelNameChange, saveIdentity } from "../application/account";
import { CHANNEL_LABELS, updateProfile, type StudentProfile } from "../application/profile";
import { useProfileData, type ProfileData } from "../application/use-profile";
import { ContactChoiceSheet, EmailSheet, PhoneSheet } from "./ContactFlows";
import { FacultyList } from "./FacultyPicker";
import { Avatar, FormMessage, LoadError, Loading, MenuRow, Sheet, SignedOut, SubHead, initialsOf } from "./parts";

// « Mes informations » (renderProfile › profile-info, profileEdit, profileContactChoice).

type Open = null | "identity" | "contact" | "email" | "phone" | "school";

function Field({ label, value, verified }: { label: string; value: string; verified?: boolean }) {
  const t = useT();
  return (
    <div className="profile-fieldrow">
      <span>{label}</span>
      <strong>{value}{verified && <BadgeCheck size={14} className="profile-ok" aria-label={t("vérifié")} />}</strong>
    </div>
  );
}

function Detail({ icon, title, onEdit, children }: { icon: ReactNode; title: string; onEdit?: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <section className="profile-detail-card">
      <div className="profile-detail-head">{icon}<strong>{title}</strong>{onEdit && <button type="button" onClick={onEdit}>{t("Modifier")}</button>}</div>
      {children}
    </section>
  );
}

function Choices<T extends string>({ legend, value, options, onChange }: { legend: string; value: T | null; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <fieldset className="profile-choices">
      <legend>{legend}</legend>
      <div>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>
        ))}
      </div>
    </fieldset>
  );
}

function IdentitySheet({ data, onClose, onSaved }: { data: ProfileData; onClose: () => void; onSaved: (message: string) => void }) {
  const t = useT();
  const { profile } = data;
  const locked = data.requests?.name_locked ?? false;
  const [firstName, setFirstName] = useState(profile.first_name);
  const [lastName, setLastName] = useState(profile.last_name);
  const [gender, setGender] = useState<Gender | null>(profile.gender);
  const [channel, setChannel] = useState(profile.preferred_channel);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameChanged = firstName.trim() !== profile.first_name || lastName.trim() !== profile.last_name;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (firstName.trim().length < 2 || lastName.trim().length < 2) return setError(t("Indiquez votre prénom et votre nom."));
    setBusy(true);
    setError(null);
    try {
      const result = await saveIdentity({
        firstName: firstName.trim(), lastName: lastName.trim(), phone: profile.phone_number ?? "", gender, channel, universityId: profile.university_id,
      }, { firstName: profile.first_name, lastName: profile.last_name }, locked);
      onSaved(result === "requested" ? t("Demande enregistrée. L’équipe AlmaDwell l’examine avant de modifier votre nom.") : t("Informations mises à jour."));
    } catch (cause) {
      setError(t(cause instanceof Error ? cause.message : "Enregistrement impossible. Réessayez."));
      setBusy(false);
    }
  }

  return (
    <Sheet title={t("Modifier mon identité")} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label htmlFor="pf-first-name">{t("Prénom")}</label>
        <input id="pf-first-name" required maxLength={60} autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
        <label htmlFor="pf-last-name">{t("Nom")}</label>
        <input id="pf-last-name" required maxLength={60} autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} />
        {locked && <div className="profile-note">{t("La modification sera examinée avant de remplacer les informations enregistrées.")}</div>}
        <Choices legend={t("Genre")} value={gender} onChange={setGender} options={GENDER_OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }))} />
        <Choices legend={t("Être contacté par")} value={channel} onChange={setChannel}
          options={(Object.keys(CHANNEL_LABELS) as StudentProfile["preferred_channel"][]).map((value) => ({ value, label: CHANNEL_LABELS[value] }))} />
        <FormMessage error={error} />
        <button type="submit" className="profile-btn is-primary" disabled={busy}>
          {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}
          {t(locked && nameChanged ? "Envoyer la demande" : "Enregistrer")}<ArrowRight size={17} aria-hidden="true" className="ad-flip" />
        </button>
      </form>
    </Sheet>
  );
}

function SchoolSheet({ data, onClose, onSaved }: { data: ProfileData; onClose: () => void; onSaved: (message: string) => void }) {
  const t = useT();
  const { profile, universities } = data;
  const [value, setValue] = useState(profile.university_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = universities.find((item) => item.id === value);

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await updateProfile({
        firstName: profile.first_name, lastName: profile.last_name, phone: profile.phone_number ?? "", gender: profile.gender,
        channel: profile.preferred_channel, universityId: value || null,
      });
      onSaved(t("Informations mises à jour."));
    } catch (cause) {
      setError(t(cause instanceof Error ? cause.message : "Enregistrement impossible. Réessayez."));
      setBusy(false);
    }
  }

  return (
    <Sheet title={t("Modifier mes études")} onClose={onClose}>
      <p>{t("Les facultés marquées ★ sont partenaires d’AlmaDwell : réduction sur votre loyer une fois votre faculté vérifiée.")}</p>
      <FacultyList universities={universities} value={value} onChange={setValue} />
      {chosen?.is_partner && (
        <div className="profile-note is-warm">
          {t("{name} est partenaire d’AlmaDwell : −{pct} % sur votre loyer pendant {months} mois, une fois votre faculté vérifiée.", {
            name: chosen.name, pct: Number(chosen.partner_discount_pct), months: Number(chosen.partner_discount_months),
          })}
        </div>
      )}
      <FormMessage error={error} />
      <button type="button" className="profile-btn is-primary" onClick={save} disabled={busy}>
        {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Enregistrer")}<ArrowRight size={17} aria-hidden="true" className="ad-flip" />
      </button>
    </Sheet>
  );
}

function Info({ data, refresh }: { data: ProfileData; refresh: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<Open>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { profile, verification, university, requests } = data;
  const name = `${profile.first_name} ${profile.last_name}`.trim();
  const nameChange = requests?.name_change ?? null;
  const faculty = stateOf(verification?.faculty ?? null);
  const saved = (text: string) => { setOpen(null); setMessage(text); refresh(); };

  async function withdraw() {
    await cancelNameChange().catch(() => undefined);
    refresh();
  }

  return (
    <>
      <div className="profile-id">
        <Avatar initials={initialsOf(profile.first_name, profile.last_name)} photoPath={verification?.photo_path ?? null} />
        <div className="profile-identity">
          <h2>{name || t("Étudiant")}</h2>
          <Link href="/profil/verification#photo" className="profile-photo-btn">{t("Modifier la photo (facultatif)")}</Link>
        </div>
      </div>

      {message && <p className="profile-form-ok" role="status">{message}</p>}

      <Detail icon={<UserRound size={18} aria-hidden="true" />} title={t("Informations personnelles")} onEdit={() => setOpen("identity")}>
        <Field label={t("Nom complet")} value={name || "—"} verified={stateOf(verification?.identity ?? null) === "approved"} />
        <Field label={t("Genre")} value={t(GENDER_OPTIONS.find((option) => option.value === profile.gender)?.label ?? "Non renseigné")} />
        <Field label={t("Contact préféré")} value={CHANNEL_LABELS[profile.preferred_channel]} />
        {nameChange?.status === "pending" && (
          <div className="profile-phone-pending">
            {t("Demande de modification en cours : {name}. Les informations validées restent inchangées jusqu’à décision.", { name: `${nameChange.first_name} ${nameChange.last_name}` })}
            <button type="button" className="profile-link" onClick={withdraw}>{t("Annuler la demande")}</button>
          </div>
        )}
        {nameChange?.status === "rejected" && (
          <div className="profile-phone-pending is-fix">
            {t("Votre demande de modification du nom a été refusée.")}{nameChange.review_note ? ` « ${nameChange.review_note} »` : ""}
          </div>
        )}
      </Detail>

      <Detail icon={<Phone size={18} aria-hidden="true" />} title={t("Mes coordonnées")} onEdit={() => setOpen("contact")}>
        <Field label={t("Email")} value={profile.email ?? "—"} verified={profile.is_email_verified} />
        <Field label={t("Téléphone")} value={profile.phone_number ? `${profile.phone_country_code} ${formatPhone(profile.phone_number)}` : t("Non renseigné")} verified={profile.is_phone_verified} />
        {(requests?.phone_change || requests?.email_change) && (
          <div className="profile-phone-pending">
            {t("Modification en attente de vérification.")}
            <button type="button" className="profile-link" onClick={() => setOpen(requests?.email_change ? "email" : "phone")}>{t("Continuer")}</button>
          </div>
        )}
      </Detail>

      <Detail icon={<GraduationCap size={18} aria-hidden="true" />} title={t("Études et établissement")} onEdit={() => setOpen("school")}>
        <Field label={t("Établissement")} value={university?.name ?? t("Non renseignée")} verified={faculty === "approved"} />
        <MenuRow href="/profil/verification#faculty" icon={<FileText size={20} aria-hidden="true" />} title={t("Justificatif étudiant")}
          sub={t(faculty === "approved" ? "Vérifié" : faculty === "pending" ? "En cours d’examen" : faculty === "rejected" ? "À corriger" : "À fournir uniquement si requis")} />
      </Detail>

      <div className="profile-note">{t("Chaque modification est enregistrée dans l’historique de votre compte, consultable par l’équipe AlmaDwell.")}</div>

      {open === "identity" && <IdentitySheet data={data} onClose={() => setOpen(null)} onSaved={saved} />}
      {open === "school" && <SchoolSheet data={data} onClose={() => setOpen(null)} onSaved={saved} />}
      {open === "contact" && <ContactChoiceSheet profile={profile} onClose={() => setOpen(null)} onPick={setOpen} />}
      {open === "phone" && <PhoneSheet profile={profile} pending={requests?.phone_change ?? null} onClose={() => setOpen(null)} onChanged={refresh} />}
      {open === "email" && <EmailSheet profile={profile} pending={requests?.email_change ?? null} onClose={() => setOpen(null)} onChanged={refresh} />}
    </>
  );
}

export function ProfileInfo() {
  const t = useT();
  const { state, refresh } = useProfileData();
  return (
    <div className="profile-page">
      <SubHead title={t("Mes informations")} />
      {state.status === "loading" ? <Loading />
        : state.status === "anonymous" ? <SignedOut text={t("Connectez-vous pour modifier vos informations.")} />
          : state.status === "error" ? <LoadError onRetry={refresh} />
            : <Info data={state.data} refresh={refresh} />}
    </div>
  );
}
