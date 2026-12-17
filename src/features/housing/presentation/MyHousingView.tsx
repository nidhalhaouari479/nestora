"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Hourglass, House, Layers, WalletCards } from "lucide-react";
import { useRemaining } from "@/features/holds/application/holds";
import { NotificationBell } from "@/features/notifications/presentation/NotificationBell";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { LanguageButton } from "@/shared/presentation/components/LanguageButton";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { isActiveVisit, visitTime, type MyHold, type MyHousing, type MyVisit } from "../application/my-housing";
import { longDay } from "../application/visit-format";
import { activeHolds, heroCase, moveProgress, useMyHousing } from "../application/use-my-housing";
import { HousingGate } from "./HousingParts";

type TileProps = { href: string; tone: "amber" | "blue" | "violet" | "green"; icon: ReactNode; title: string; text: string; children: ReactNode };

function Tile({ href, tone, icon, title, text, children }: TileProps) {
  return (
    <Link href={href} className={`hz-tile ${tone}`}>
      <span className="hz-tile-top"><span aria-hidden="true">{icon}</span><ChevronRight size={15} aria-hidden="true" /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </Link>
  );
}

// "4 h 15 min" before the first option expires.
function HoldTimer({ expiresAt }: { expiresAt: string }) {
  const remaining = useRemaining(expiresAt, 0, 30_000);
  const minutes = Math.max(0, Math.floor(remaining / 60_000));
  return <strong>{`${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`}</strong>;
}

type HeroPhoto = { url: string; position: string } | null | undefined;

// Photo card at the top of Mon logement (dossier, visit or option), a shortcut to its follow-up page.
function HeroCard({ href, photo, tag, tone, title, children }: { href: string; photo: HeroPhoto; tag: string; tone?: "visit" | "hold"; title: string; children: ReactNode }) {
  return (
    <Link href={href} className="hz-hero">
      <span className="hz-hero-photo" aria-hidden="true"
        style={{ backgroundImage: `url('${photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: photo?.position ?? "center 35%" }} />
      <span className="hz-hero-copy">
        <span className={`hz-tag${tone ? ` ${tone}` : ""}`}><i aria-hidden="true" />{tag}</span>
        <span>
          <strong className="hz-hero-title">{title}</strong>
          <small>{children}</small>
        </span>
      </span>
      <span className="hz-hero-arrow" aria-hidden="true"><ChevronRight size={18} /></span>
    </Link>
  );
}

// Visit shown at the top: the next confirmed appointment, else the latest request still waiting.
function heroVisit(visits: MyVisit[]) {
  const active = visits.filter((visit) => isActiveVisit(visit.status));
  const confirmed = active.filter((visit) => visit.status === "confirmed" && visitTime(visit))
    .sort((a, b) => (visitTime(a) ?? 0) - (visitTime(b) ?? 0));
  return confirmed[0] ?? [...active].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

function VisitHero({ visit }: { visit: MyVisit }) {
  const t = useT();
  const locale = useIntlLocale();
  const when = visitTime(visit);
  const alternatives = visit.status === "slot_confirmation" && (visit.alternative_slots?.length ?? 0) > 0;
  const count = visit.proposed_slots.length;
  return (
    <HeroCard href={`/mon-logement/visites/${visit.id}`} photo={visit.listing.photo} tone="visit" title={visit.listing.title}
      tag={t(visit.status === "confirmed" ? "Visite confirmée" : alternatives ? "2 créneaux proposés" : "En attente de confirmation")}>
      {visit.status === "confirmed" && when
        ? `${longDay(when, locale)} · ${visit.slot_start} – ${visit.slot_end}`
        : alternatives ? t("Choisissez un créneau proposé") : `${t(count === 1 ? "{n} créneau transmis" : "{n} créneaux transmis", { n: count })} · ${t("En attente du retour du propriétaire")}`}
    </HeroCard>
  );
}

function HoldHero({ hold }: { hold: MyHold }) {
  const t = useT();
  const remaining = useRemaining(hold.expires_at, 0, 30_000);
  const minutes = Math.max(0, Math.floor(remaining / 60_000));
  return (
    <HeroCard href={`/options/${hold.id}`} photo={hold.listing.photo} tone="hold" title={hold.listing.title} tag={t("Option active")}>
      {t("{time} restantes", { time: `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min` })}
    </HeroCard>
  );
}

function Hub({ data }: { data: MyHousing }) {
  const t = useT();
  const locale = useIntlLocale();
  const { visits, holds, cases } = data;
  const live = activeHolds(holds).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const activeVisits = visits.filter((visit) => isActiveVisit(visit.status));
  const next = activeVisits
    .filter((visit) => visit.status === "confirmed" && visitTime(visit))
    .sort((a, b) => (visitTime(a) ?? 0) - (visitTime(b) ?? 0))[0];
  const dossier = heroCase(cases);
  const visit = heroVisit(visits);
  const progress = dossier ? moveProgress(dossier) : null;
  const renting = cases.some((item) => item.status === "move_in");
  const plural = (count: number, one: string, many: string) => t(count === 1 ? one : many, { n: count });
  const nextLabel = next ? `${new Intl.DateTimeFormat(locale, { timeZone: "Africa/Tunis", day: "numeric", month: "short" }).format(visitTime(next)!)} · ${next.slot_start}` : "";

  return (
    <>
      {/* Priority: active dossier, then a visit in progress, then an active option, else the empty card. */}
      {dossier && progress ? (
        <HeroCard href="/mon-logement/emmenagement" photo={dossier.listing?.photo} title={dossier.listing?.title ?? t("Mon dossier de location")}
          tag={t(progress.done ? "Logement actif" : progress.step <= 1 ? "Demande en vérification" : "Dossier actif")}>
          {t(progress.status)}
        </HeroCard>
      ) : visit ? (
        <VisitHero visit={visit} />
      ) : live[0] ? (
        <HoldHero hold={live[0]} />
      ) : (
        <section className="hz-none" aria-labelledby="hz-none-title">
          <h2 id="hz-none-title">{t("Votre futur chez-vous")}</h2>
          <p>{t("Vos dossiers apparaîtront ici après une demande de réservation.")}</p>
          <Link href="/explore" className="hz-action">{t("Découvrir les logements")}</Link>
        </section>
      )}

      <div className="hz-section"><h2>{t("Mon suivi")}</h2></div>
      <div className="hz-grid">
        <Tile href="/mon-logement/options" tone="amber" icon={<Hourglass size={19} />} title={t("Options 24 h")}
          text={plural(live.length, "{n} option active", "{n} options actives")}>
          <span className="hz-meta">
            {live[0] ? <>{t("La première expire dans")}<HoldTimer expiresAt={live[0].expires_at} /></> : t("Retrouvez votre historique")}
          </span>
        </Tile>
        <Tile href="/mon-logement/visites" tone="blue" icon={<CalendarDays size={19} />} title={t("Mes visites")}
          text={plural(activeVisits.length, "{n} visite en cours", "{n} visites en cours")}>
          <span className="hz-meta">{next ? <>{t("Prochaine visite")}<strong>{nextLabel}</strong></> : t("Suivre mes rendez-vous")}</span>
        </Tile>
        <Tile href="/mon-logement/emmenagement" tone="violet" icon={<Layers size={19} />} title={t("Emménagement")}
          text={progress && progress.step > 0 ? t("Étape {n} sur 6", { n: progress.step }) : t("Aucun dossier actif")}>
          <span className="hz-steps" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => <i key={index} className={progress && index < progress.step ? "on" : ""} />)}
          </span>
          <span className="hz-meta">{progress && progress.step > 0 ? t(progress.status) : t("Votre parcours logement")}</span>
        </Tile>
        <Tile href="/mon-logement/loyer" tone="green" icon={<WalletCards size={19} />} title={t("Suivi de loyer")}
          text={t(renting ? "Location active" : "Aucune location active")}>
          <span className="hz-meta">{t("Paiements et historique")}</span>
        </Tile>
      </div>
    </>
  );
}

export function MyHousingView() {
  const t = useT();
  const { state, retry } = useMyHousing();
  return (
    <div className="hz-hub">
      <header className="hz-hub-head">
        <div className="hz-hub-top">
          <span className="hz-hub-brand"><House size={19} aria-hidden="true" /><Wordmark /></span>
          {/* Same actions as the Accueil header: language pill + notification bell (with unread badge). */}
          <div className="dc-top-actions">
            <LanguageButton />
            <NotificationBell />
          </div>
        </div>
        <h1>{t("Mon logement")}</h1>
      </header>
      <HousingGate state={state} retry={retry}>{(data) => <Hub data={data} />}</HousingGate>
    </div>
  );
}
