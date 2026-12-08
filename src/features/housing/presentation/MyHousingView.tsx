"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Bell, CalendarDays, ChevronRight, Hourglass, House, Layers, UserRound, WalletCards } from "lucide-react";
import { useRemaining } from "@/features/holds/application/holds";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { isActiveVisit, visitTime, type MyHousing } from "../application/my-housing";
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
  const progress = dossier ? moveProgress(dossier) : null;
  const renting = cases.some((item) => item.status === "move_in");
  const plural = (count: number, one: string, many: string) => t(count === 1 ? one : many, { n: count });
  const nextLabel = next ? `${new Intl.DateTimeFormat(locale, { timeZone: "Africa/Tunis", day: "numeric", month: "short" }).format(visitTime(next)!)} · ${next.slot_start}` : "";

  return (
    <>
      {dossier && progress ? (
        <Link href="/mon-logement/emmenagement" className="hz-hero">
          <span className="hz-hero-photo" aria-hidden="true"
            style={{ backgroundImage: `url('${dossier.listing?.photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: dossier.listing?.photo?.position ?? "center 35%" }} />
          <span className="hz-hero-copy">
            <span className="hz-tag"><i aria-hidden="true" />{t(progress.done ? "Logement actif" : progress.step <= 1 ? "Demande en vérification" : "Dossier actif")}</span>
            <span>
              <strong className="hz-hero-title">{dossier.listing?.title ?? t("Mon dossier de location")}</strong>
              <small>{t(progress.status)}</small>
            </span>
          </span>
          <span className="hz-hero-arrow" aria-hidden="true"><ChevronRight size={18} /></span>
        </Link>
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
          <span className="hz-hub-actions">
            <Link href="/notifications" aria-label={t("Notifications")}><Bell size={19} aria-hidden="true" /></Link>
            <Link href="/profil" aria-label={t("Profil")}><UserRound size={19} aria-hidden="true" /></Link>
          </span>
        </div>
        <h1>{t("Mon logement")}</h1>
      </header>
      <HousingGate state={state} retry={retry}>{(data) => <Hub data={data} />}</HousingGate>
    </div>
  );
}
