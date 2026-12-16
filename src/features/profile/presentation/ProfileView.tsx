"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Bell, Camera, Check, ChevronRight, CircleHelp, Clock3, Gift, Globe, GraduationCap, IdCard, Info,
  KeyRound, Layers, Loader2, LogOut, Mail, Pencil, Phone, ShieldCheck, TriangleAlert, UserRound,
} from "lucide-react";
import { useLocale, useT } from "@/shared/i18n/client";
import { LOCALE_NAMES } from "@/shared/i18n/locale";
import { CASE_LABELS, caseDisplayStatus, type MyCase } from "@/features/housing/application/my-housing";
import { signOut } from "../application/profile";
import {
  activeCases, contactState, identityState, overallState, requiredDone, useProfileData,
  type ProfileData, type ProfileOverall, type RequirementState,
} from "../application/use-profile";
import { Avatar, LoadError, Loading, MainHead, MenuRow, Sheet, SignedOut, initialsOf } from "./parts";

// Profil V4 (renderProfile + profileV2Identity + profileV2Verification + profileActiveDossiers).

const STATUS: Record<ProfileOverall, { label: string; tone: string; icon: typeof Check }> = {
  ok: { label: "Profil vérifié", tone: "", icon: Check },
  missing: { label: "À compléter", tone: "warm", icon: Info },
  pending: { label: "Vérification en cours", tone: "warm", icon: Clock3 },
  fix: { label: "Correction requise", tone: "fix", icon: TriangleAlert },
};

export function ProfileStatus({ state }: { state: ProfileOverall }) {
  const t = useT();
  const { label, tone, icon: Icon } = STATUS[state];
  return <span className={`profile-status ${tone}`}><Icon size={13} aria-hidden="true" />{t(label)}</span>;
}

function IdentityCard({ data }: { data: ProfileData }) {
  const t = useT();
  const { profile, verification, university } = data;
  const name = `${profile.first_name} ${profile.last_name}`.trim() || t("Étudiant");
  const done = requiredDone(data);
  return (
    <section className="pv2-identity" aria-label={t("Mon compte")}>
      <div className="pv2-idrow">
        <div className="pv2-avatarwrap" style={{ ["--verification-progress" as string]: `${done * 50}%` }}
          role="group" aria-label={t("{n} vérifications obligatoires validées sur 2", { n: done })}>
          <Avatar initials={initialsOf(profile.first_name, profile.last_name)} photoPath={verification?.photo_path ?? null} />
          <Link href="/profil/verification#photo" className="pv2-photobtn" aria-label={t("Modifier la photo (facultatif)")}><Camera size={13} aria-hidden="true" /></Link>
        </div>
        <div className="pv2-name">
          <h2>{name}</h2>
          <div className="profile-school"><GraduationCap size={15} aria-hidden="true" />{university?.name ?? t("Établissement à renseigner")}</div>
        </div>
        <Link href="/profil/informations" className="profile-edit" aria-label={t("Modifier mes informations")}><Pencil size={16} aria-hidden="true" /></Link>
      </div>
      <div className="pv2-idfoot">
        <span className="pv2-account-label">{t("Compte étudiant")}</span>
        <ProfileStatus state={overallState(data)} />
      </div>
    </section>
  );
}

export function ReferralEntry() {
  const t = useT();
  return (
    <Link href="/profil/parrainage" className="pv5-ref-entry">
      <span className="pv5-entry-icon" aria-hidden="true"><Gift size={24} /></span>
      <span className="pv5-entry-copy">
        <strong>{t("Parrainer et gagner")}</strong>
        <small>{t("Invitez vos amis avec votre code personnel.")}</small>
      </span>
      <span className="pv5-entry-arrow" aria-hidden="true"><ChevronRight size={16} className="ad-flip" /></span>
    </Link>
  );
}

const JOURNEY: Record<Exclude<ProfileOverall, "ok">, { title: string; text: string; icon: typeof IdCard; action: string }> = {
  missing: { title: "Complétez votre profil", text: "Les informations à vérifier sont indiquées ci-dessous.", icon: IdCard, action: "Compléter mon profil" },
  pending: { title: "Vérification en cours", text: "Nous examinons les informations que vous avez transmises.", icon: Clock3, action: "Suivre ma vérification" },
  fix: { title: "Une correction est nécessaire", text: "Consultez le document concerné et les détails de la correction.", icon: TriangleAlert, action: "Voir la correction" },
};

function stepLabel(kind: "identity" | "contact", state: RequirementState) {
  if (state === "ok") return "Vérification terminée";
  if (state === "pending") return "Transmis · en cours d’examen";
  if (state === "fix") return "Justificatif à corriger";
  return kind === "identity" ? "Document à fournir" : "À vérifier";
}

function Verification({ data }: { data: ProfileData }) {
  const t = useT();
  const overall = overallState(data);
  const steps = [
    { kind: "identity" as const, icon: IdCard, title: "Pièce d’identité", state: identityState(data), href: "/profil/verification#identity" },
    { kind: "contact" as const, icon: Phone, title: "Téléphone", state: contactState(data), href: "/profil/verification#phone" },
  ];

  if (overall === "ok") {
    return (
      <>
        <div className="pv2-heading"><h2>{t("Mon identité")}</h2></div>
        <section className="pv2-verified">
          <div className="pv2-trust-top">
            <span className="pv2-trust-icon" aria-hidden="true"><ShieldCheck size={24} /></span>
            <div><strong>{t("Votre compte est vérifié")}</strong></div>
          </div>
          <div className="pv2-trust-grid">
            {steps.map((step) => (
              <Link key={step.kind} href={step.href}>
                <step.icon size={19} aria-hidden="true" />
                <div><strong>{t(step.kind === "identity" ? "Identité" : "Téléphone")}</strong><small>{t(step.kind === "identity" ? "Vérifiée" : "Vérifié")}</small></div>
                <Check size={13} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      </>
    );
  }

  const journey = JOURNEY[overall];
  return (
    <>
      <div className="pv2-heading"><h2>{t("Mon identité")}</h2><small>{t(overall === "pending" ? "Suivi en cours" : "Votre prochaine étape")}</small></div>
      <section className={`pv2-journey${overall === "fix" ? " fix" : ""}`}>
        <div className="pv2-trust-top">
          <span className="pv2-trust-icon" aria-hidden="true"><journey.icon size={24} /></span>
          <div><strong>{t(journey.title)}</strong><p>{t(journey.text)}</p></div>
        </div>
        <div className="pv2-steps">
          {steps.map((step) => {
            const Icon = step.state === "ok" ? Check : step.state === "pending" ? Clock3 : step.state === "fix" ? TriangleAlert : step.icon;
            return (
              <Link key={step.kind} href={step.href} className="pv2-step">
                <span className={`pv2-node ${step.state}`} aria-hidden="true"><Icon size={19} /></span>
                <div><strong>{t(step.title)}</strong><small>{t(stepLabel(step.kind, step.state))}</small></div>
                <ChevronRight size={15} aria-hidden="true" className="ad-flip" />
              </Link>
            );
          })}
        </div>
        <div className="pv2-optional"><Info size={15} aria-hidden="true" />{t("Photo facultative · justificatif étudiant si requis")}</div>
        <Link href="/profil/verification" className="profile-btn is-primary">{t(journey.action)}<ArrowRight size={17} aria-hidden="true" className="ad-flip" /></Link>
      </section>
    </>
  );
}

function caseLink(item: MyCase) {
  return item.status === "move_in" ? "/mon-logement/emmenagement" : "/mon-logement/dossier";
}

function ActiveDossiers({ data }: { data: ProfileData }) {
  const t = useT();
  const active = activeCases(data.housing);
  return (
    <>
      <div className="pv2-heading"><h2>{t("Dossiers actifs")}</h2><small>{active.length ? t("{n} en cours", { n: active.length }) : ""}</small></div>
      <div className="profile-dossiers">
        {active.length ? active.map((item) => {
          const title = item.listing?.title ?? item.reference;
          return (
            <Link key={item.id} href={caseLink(item)} className="profile-dossier" aria-label={t("Ouvrir le dossier {name}", { name: title })}>
              {item.listing?.photo?.url
                // eslint-disable-next-line @next/next/no-img-element -- listing photo from the media bucket
                ? <img src={item.listing.photo.url} alt="" style={{ objectPosition: item.listing.photo.position }} />
                : <span className="profile-dossier-ph" aria-hidden="true"><Layers size={20} /></span>}
              <span className="profile-dossier-copy">
                <strong>{title}</strong>
                <small><Clock3 size={12} aria-hidden="true" />{t(CASE_LABELS[caseDisplayStatus(item)]?.label ?? item.status)}</small>
              </span>
              <ChevronRight size={15} aria-hidden="true" className="ad-flip" />
            </Link>
          );
        }) : (
          <div className="profile-dossier-empty"><Layers size={19} aria-hidden="true" /><span>{t("Aucun dossier actif pour le moment.")}</span></div>
        )}
      </div>
    </>
  );
}

function LogoutSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function leave() {
    setBusy(true);
    await signOut();
    router.replace("/welcome");
  }
  return (
    <Sheet title={t("Déconnexion")} onClose={onClose}>
      <div className="profile-logout-dialog">
        <div className="profile-logout-emblem" aria-hidden="true"><LogOut size={29} className="ad-flip" /></div>
        <h2>{t("Se déconnecter ?")}</h2>
        <p>{t("Souhaitez-vous vraiment vous déconnecter de votre compte ?")}</p>
        <div className="profile-logout-actions">
          <button type="button" className="profile-btn is-outline" onClick={onClose}>{t("Annuler")}</button>
          <button type="button" className="profile-btn is-danger" onClick={leave} disabled={busy}>
            {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Se déconnecter")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function ProfileView() {
  const t = useT();
  const locale = useLocale();
  const { state, refresh } = useProfileData();
  const [leaving, setLeaving] = useState(false);

  let content;
  if (state.status === "loading") content = <Loading />;
  else if (state.status === "anonymous") content = <SignedOut text={t("Connectez-vous pour retrouver votre profil, vos vérifications et vos dossiers.")} />;
  else if (state.status === "error") content = <LoadError onRetry={refresh} />;
  else {
    const { data } = state;
    const photoMissing = overallState(data) === "ok" && !data.verification?.photo_path;
    content = (
      <>
        <IdentityCard data={data} />
        <ReferralEntry />
        <Verification data={data} />
        {photoMissing && (
          <Link href="/profil/verification#photo" className="pv2-photo-note">
            <Camera size={17} aria-hidden="true" />
            <span><strong>{t("Ajouter une photo")}</strong><small>{t("Facultatif · votre profil reste vérifié")}</small></span>
            <ChevronRight size={15} aria-hidden="true" className="ad-flip" />
          </Link>
        )}
        <ActiveDossiers data={data} />

        <div className="profile-section-label">{t("Mon compte")}</div>
        <div className="profile-group">
          <MenuRow href="/profil/informations" icon={<UserRound size={22} aria-hidden="true" />} title={t("Mes informations")} sub={t("Identité, coordonnées et études")} />
          <MenuRow href="/profil/verification" icon={<ShieldCheck size={22} aria-hidden="true" />} title={t("Vérification du compte")} />
        </div>
        <div className="profile-section-label">{t("Préférences et sécurité")}</div>
        <div className="profile-group">
          <MenuRow href="/profil/notifications" icon={<Bell size={22} aria-hidden="true" />} title={t("Notifications")} />
          <MenuRow href="/profil/securite" icon={<KeyRound size={22} aria-hidden="true" />} title={t("Sécurité du compte")} />
          <MenuRow href="/profil/langue" icon={<Globe size={22} aria-hidden="true" />} title={t("Langue de l’application")} sub={LOCALE_NAMES[locale]} />
        </div>
        <div className="profile-section-label">{t("Assistance")}</div>
        <div className="profile-group">
          <MenuRow href="/profil/faq" icon={<CircleHelp size={22} aria-hidden="true" />} title={t("FAQ — Questions fréquentes")} />
          <MenuRow href="/profil/assistance" icon={<Mail size={22} aria-hidden="true" />} title={t("Contacter l’assistance")} />
        </div>
        <button type="button" className="pv2-logout" onClick={() => setLeaving(true)}><LogOut size={17} aria-hidden="true" className="ad-flip" />{t("Déconnexion")}</button>
        {leaving && <LogoutSheet onClose={() => setLeaving(false)} />}
      </>
    );
  }

  return (
    <div className="profile-page profile-v2">
      <MainHead title={t("Profil")} />
      {content}
    </div>
  );
}
