"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Bell, CalendarDays, ChevronRight, Clock3, FileText, Gift, Heart, Loader2, LogOut, Mail, Phone, Settings, ShieldAlert, UserRound } from "lucide-react";
import { formatDeadline, STUDENT_HOLDS_LIMIT } from "@/features/holds/application/holds";
import { isActiveVisit, loadMyHousing, type MyHousing } from "@/features/housing/application/my-housing";
import { MAX_ACTIVE_VISITS, activeCase, activeHolds } from "@/features/housing/application/use-my-housing";
import { useVisitQuota } from "@/features/visits/application/visit-quota";
import { formatPhone } from "@/features/auth/application/credentials";
import { CHANNEL_LABELS, loadProfile, loadSuspension, loadUniversities, signOut, type StudentProfile } from "../application/profile";

type State =
  | { status: "loading" } | { status: "anonymous" } | { status: "error" }
  | { status: "ready"; profile: StudentProfile; university: string | null; housing: MyHousing | null; suspendedUntil: string | null };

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
        const [universities, housing, suspendedUntil] = await Promise.all([loadUniversities(), loadMyHousing().catch(() => null), loadSuspension().catch(() => null)]);
        const university = universities.find((item) => item.id === profile.university_id)?.name ?? null;
        if (alive) setState({ status: "ready", profile, university, housing, suspendedUntil });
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

  const { profile, university, housing, suspendedUntil } = state;
  const name = `${profile.first_name} ${profile.last_name}`.trim() || "Étudiant";
  const verified = profile.is_email_verified && profile.is_phone_verified;
  const visits = housing?.visits.filter((visit) => isActiveVisit(visit.status)).length ?? 0;
  const holds = housing ? activeHolds(housing.holds).length : 0;
  const currentCase = housing ? activeCase(housing.cases) : null;
  const memberSince = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(profile.created_at));

  return (
    <>
      <section className="pf-hero" aria-label="Mon compte">
        <span className="pf-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
        <div>
          <h2>{name}</h2>
          <p>{university ?? "Faculté non renseignée"}</p>
          <span className={`pf-badge${verified ? "" : " is-pending"}`}>
            {verified ? <><BadgeCheck size={14} aria-hidden="true" />Compte vérifié</> : "Vérification incomplète"}
          </span>
        </div>
      </section>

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
