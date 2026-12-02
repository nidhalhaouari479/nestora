"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Bell, CalendarDays, ChevronRight, Clock3, FileText, Gift, Heart, Loader2, LogOut, Mail, Phone, Settings, ShieldAlert, ShieldCheck, UserRound, WalletCards } from "lucide-react";
import { formatDeadline, STUDENT_HOLDS_LIMIT } from "@/features/holds/application/holds";
import { isActiveVisit, loadMyHousing, type MyHousing } from "@/features/housing/application/my-housing";
import { MAX_ACTIVE_VISITS, activeCase, activeHolds } from "@/features/housing/application/use-my-housing";
import { useVisitQuota } from "@/features/visits/application/visit-quota";
import { formatPhone } from "@/features/auth/application/credentials";
import { loadVerificationStatus, stateOf, STATE_LABELS, type VerificationStatus } from "@/features/verification/application/verification";
import { ProgressAvatar } from "@/features/verification/presentation/ProgressAvatar";
import { CHANNEL_LABELS, loadProfile, loadSuspension, loadUniversities, signOut, type StudentProfile } from "../application/profile";

type State =
  | { status: "loading" } | { status: "anonymous" } | { status: "error" }
  | { status: "ready"; profile: StudentProfile; university: string | null; housing: MyHousing | null; suspendedUntil: string | null; verification: VerificationStatus | null };

function Row({ href, icon, title, text, tone = "sand" }: { href: string; icon: ReactNode; title: string; text: string; tone?: "sand" | "teal" }) {
  return (
    <Link href={href} className="pf-row">
      <span className={`pf-row-icon tone-${tone}`} aria-hidden="true">{icon}</span>
      <span className="pf-row-copy"><strong>{title}</strong><small>{text}</small></span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

function Stat({ icon, value, label, tone }: { icon: ReactNode; value: string; label: string; tone: "teal" | "blue" | "sand" | "alert" }) {
  return (
    <li className={`pf-stat tone-${tone}`}>
      <span aria-hidden="true">{icon}</span>
      <strong>{value}</strong>
      <small>{label}</small>
    </li>
  );
}

export function ProfileView() {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [leaving, setLeaving] = useState(false);
  const quota = useVisitQuota();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const profile = await loadProfile();
        if (!profile) {
          if (alive) setState({ status: "anonymous" });
          return;
        }
        const [universities, housing, suspendedUntil, verification] = await Promise.all([
          loadUniversities(), loadMyHousing().catch(() => null), loadSuspension().catch(() => null), loadVerificationStatus().catch(() => null),
        ]);
        const university = universities.find((item) => item.id === profile.university_id)?.name ?? null;
        if (alive) setState({ status: "ready", profile, university, housing, suspendedUntil, verification });
      } catch {
        if (alive) setState({ status: "error" });
      }
    })();
    return () => { alive = false; };
  }, []);

  async function logout() {
    setLeaving(true);
    await signOut();
    router.replace("/auth");
  }

  if (state.status === "loading") {
    return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />Chargement de ton profil…</p>;
  }
  if (state.status === "anonymous") {
    return (
      <div className="empty-state">
        <p>Connecte-toi pour voir ton profil, tes visites gratuites et tes options.</p>
        <Link href="/auth" className="secondary-button">Se connecter</Link>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="empty-state">
        <p>Impossible de charger ton profil pour le moment.</p>
        <button type="button" className="secondary-button" onClick={() => window.location.reload()}>Réessayer</button>
      </div>
    );
  }

  const { profile, university, housing, suspendedUntil, verification } = state;
  const name = `${profile.first_name} ${profile.last_name}`.trim() || "Étudiant";
  // Before migration 202611250003 the verification status is missing: e-mail + phone as before.
  const done = verification?.done ?? (Number(profile.is_email_verified) + Number(profile.is_phone_verified));
  const total = verification?.total ?? 2;
  const verified = done >= total;
  const percent = Math.round((done / total) * 100);
  const steps = verification ? [
    { id: "identity", label: "Identité", hint: "Obligatoire pour visiter ou louer", state: stateOf(verification.identity) },
    ...(verification.email ? [{ id: "email", label: "E-mail", hint: "Code envoyé par e-mail", state: verification.email.verified ? "approved" as const : "none" as const }] : []),
    { id: "phone", label: "Téléphone", hint: "Code par SMS", state: verification.phone.verified ? "approved" as const : "none" as const },
    { id: "faculty", label: "Faculté", hint: verification.partner && !verification.partner.eligible ? `★ −${Number(verification.partner.discount_pct)} % sur ton loyer une fois vérifiée` : "Attestation ou carte étudiant", state: stateOf(verification.faculty) },
    { id: "photo", label: "Photo de profil", hint: "Facultatif", state: stateOf(verification.photo) },
  ] : [];
  const visits = housing?.visits.filter((visit) => isActiveVisit(visit.status)).length ?? 0;
  const holds = housing ? activeHolds(housing.holds).length : 0;
  const currentCase = housing ? activeCase(housing.cases) : null;
  const memberSince = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(profile.created_at));

  return (
    <>
      <section className="pf-hero" aria-label="Mon compte">
        <ProgressAvatar initial={name.charAt(0).toUpperCase()} photoPath={verification?.photo_path ?? null} done={done} total={total} />
        <div>
          <h2>{name}</h2>
          <p>{university ?? "Faculté non renseignée"}</p>
          <span className={`pf-badge${verified ? "" : " is-pending"}`}>
            {verified ? <><BadgeCheck size={14} aria-hidden="true" />Profil vérifié</> : `Profil vérifié à ${percent} %`}
          </span>
        </div>
      </section>

      {verification && !verified && (
        <section className="pf-card vf-todo" aria-labelledby="vf-todo-title">
          <div className="vf-todo-head">
            <h2 id="vf-todo-title" className="pf-card-title">Complète ton profil</h2>
            <span className="mh-badge tone-blue">{done} / {total}</span>
          </div>
          <ul>
            {steps.map((step) => (
              <li key={step.id}>
                <Link href={`/profil/verification#${step.id}`} className={`vf-todo-row is-${step.state}`}>
                  <span className="vf-todo-dot" aria-hidden="true">{step.state === "approved" ? <BadgeCheck size={16} /> : null}</span>
                  <span className="pf-row-copy"><strong>{step.label}</strong><small>{step.state === "none" ? step.hint : STATE_LABELS[step.state]}</small></span>
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {!verification.identity_ready && <p className="vf-todo-note">Ton identité est nécessaire pour demander une visite ou louer un logement.</p>}
        </section>
      )}

      <ul className="pf-stats" aria-label="Mon activité">
        <Stat icon={<Gift size={18} />} tone={quota && quota.free_left === 0 ? "sand" : "teal"}
          value={quota ? `${quota.free_left} / ${quota.free_total}` : "—"} label="Visites gratuites restantes" />
        <Stat icon={<CalendarDays size={18} />} tone="blue" value={`${visits} / ${MAX_ACTIVE_VISITS}`} label="Visites en cours" />
        <Stat icon={<Clock3 size={18} />} tone="sand" value={`${holds} / ${STUDENT_HOLDS_LIMIT}`} label="Options 24 h actives" />
        <Stat icon={<FileText size={18} />} tone="teal" value={currentCase ? "1" : "0"} label="Dossier de location" />
      </ul>

      {quota && quota.free_left === 0 && quota.visit_fee_tnd > 0 && (
        <p className="mh-notice tone-sand"><Gift size={16} aria-hidden="true" /><span>Tes 3 visites gratuites sont utilisées : chaque nouvelle visite coûte {quota.visit_fee_tnd} TND.</span></p>
      )}
      {suspendedUntil && (
        <p className="mh-notice tone-sand"><ShieldAlert size={16} aria-hidden="true" /><span>Nouvelles options suspendues jusqu’à {formatDeadline(suspendedUntil, 0)}.</span></p>
      )}

      <section className="pf-card" aria-labelledby="pf-contact">
        <h2 id="pf-contact" className="pf-card-title">Mes coordonnées</h2>
        <dl className="pf-details">
          <div><dt><Mail size={15} aria-hidden="true" />E-mail</dt><dd>{profile.email ?? "—"}{profile.is_email_verified && <BadgeCheck size={14} className="pf-ok" aria-label="vérifié" />}</dd></div>
          <div><dt><Phone size={15} aria-hidden="true" />Téléphone</dt><dd>{profile.phone_number ? `${profile.phone_country_code} ${formatPhone(profile.phone_number)}` : "—"}{profile.is_phone_verified && <BadgeCheck size={14} className="pf-ok" aria-label="vérifié" />}</dd></div>
          <div><dt><UserRound size={15} aria-hidden="true" />Contact préféré</dt><dd>{CHANNEL_LABELS[profile.preferred_channel]}</dd></div>
          <div><dt><CalendarDays size={15} aria-hidden="true" />Membre depuis</dt><dd>{memberSince}</dd></div>
        </dl>
        <Link href="/profil/parametres" className="primary-button pf-settings-button"><Settings size={18} aria-hidden="true" />Paramètres du compte</Link>
      </section>

      <h2 className="mh-section-title">Mon compte</h2>
      <div className="pf-rows">
        <Row href="/profil/parametres" icon={<UserRound size={20} />} title="Informations personnelles" text="Nom, téléphone, faculté et mot de passe" />
        <Row href="/profil/verification" icon={<ShieldCheck size={20} />} title="Vérification du profil" text={verified ? "Profil entièrement vérifié" : `${done} étape${done > 1 ? "s" : ""} validée${done > 1 ? "s" : ""} sur ${total}`} tone={verified ? "teal" : "sand"} />
        <Row href="/portefeuille" icon={<WalletCards size={20} />} title="Mon portefeuille" text="Solde et code de parrainage" tone="teal" />
        <Row href="/favoris" icon={<Heart size={20} />} title="Mes favoris" text="Les logements que tu as enregistrés" />
        <Row href="/notifications" icon={<Bell size={20} />} title="Notifications" text="Visites, options, paiements et sécurité du compte" />
      </div>

      <h2 className="mh-section-title">Ma location</h2>
      <div className="pf-rows">
        <Row href="/mon-logement/visites" icon={<CalendarDays size={20} />} title="Mes visites" text={`${visits} en cours · ${quota ? `${quota.free_left} gratuite${quota.free_left > 1 ? "s" : ""} restante${quota.free_left > 1 ? "s" : ""}` : "3 visites gratuites"}`} />
        <Row href="/mon-logement/options" icon={<Clock3 size={20} />} title="Mes options 24 h" text={`${holds} active${holds > 1 ? "s" : ""} sur ${STUDENT_HOLDS_LIMIT}`} />
        <Row href="/mon-logement/dossier" icon={<FileText size={20} />} title="Mon dossier" text={currentCase ? currentCase.reference : "Aucun dossier en cours"} tone="teal" />
      </div>

      <button type="button" className="pf-logout" onClick={logout} disabled={leaving}>
        {leaving ? <Loader2 className="spin-icon" size={18} aria-hidden="true" /> : <LogOut size={18} aria-hidden="true" />}
        Se déconnecter
      </button>
    </>
  );
}
