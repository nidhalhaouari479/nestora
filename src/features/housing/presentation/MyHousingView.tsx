"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3, House, KeyRound, Lock, ReceiptText } from "lucide-react";
import { useRemaining } from "@/features/holds/application/holds";
import { CASE_LABELS, isActiveVisit, type MyHousing } from "../application/my-housing";
import { MAX_ACTIVE_VISITS, activeCase, activeHolds, isPendingVisit, moveInUnlocked, useMyHousing } from "../application/use-my-housing";
import { HousingGate, Thumb } from "./HousingParts";

type TileProps = {
  href?: string; icon: ReactNode; tone: "sand" | "blue" | "teal" | "locked"; badge?: ReactNode;
  value: ReactNode; title: string; text: string;
};

function Tile({ href, icon, tone, badge, value, title, text }: TileProps) {
  const body = (
    <>
      <span className="mh-tile-top">
        <span className={`mh-tile-icon tone-${tone}`} aria-hidden="true">{icon}</span>
        {badge}
      </span>
      <strong className="mh-tile-value">{value}</strong>
      <span className="mh-tile-title">{title}</span>
      <small>{text}</small>
    </>
  );
  const className = `mh-tile${tone === "locked" ? " is-locked" : ""}`;
  return href ? <Link href={href} className={className}>{body}</Link> : <div className={className} aria-disabled="true">{body}</div>;
}

// "11 h 42" left on the option that ends first.
function HoldCountdown({ expiresAt }: { expiresAt: string }) {
  const remaining = useRemaining(expiresAt, 0, 30_000);
  const minutes = Math.ceil(remaining / 60_000);
  return <>{`${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`}</>;
}

function plural(count: number, one: string, many: string) {
  return count > 1 ? many : one;
}

function Hub({ data }: { data: MyHousing }) {
  const { visits, holds, cases } = data;
  const current = activeCase(cases);
  const live = activeHolds(holds).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const activeVisits = visits.filter((visit) => isActiveVisit(visit.status));
  const confirmed = activeVisits.filter((visit) => visit.status === "confirmed").length;
  const pending = activeVisits.filter(isPendingVisit).length;
  const moveIn = moveInUnlocked(cases);
  const empty = visits.length + holds.length + cases.length === 0;

  const visitText = activeVisits.length === 0
    ? "Aucune demande active"
    : [confirmed && `${confirmed === 1 ? "Une" : confirmed} ${plural(confirmed, "confirmée", "confirmées")}`, pending && `${pending === 1 ? "une" : pending} en attente`]
      .filter(Boolean).join(", ").replace(/^./, (char) => char.toUpperCase());

  return (
    <>
      {empty ? (
        <section className="mh-empty" aria-labelledby="mh-empty-title">
          <span className="mh-empty-icon" aria-hidden="true"><House size={26} /></span>
          <h2 id="mh-empty-title">Aucune démarche active</h2>
          <p>Explore les logements, demande une visite ou pose une option. Tu retrouveras tout ici.</p>
          <Link href="/explore" className="primary-button">Explorer les logements</Link>
        </section>
      ) : (
        <>
          <p className="eyebrow">Ton espace personnel</p>
          <h2 className="mh-headline">Toutes tes démarches, sans bloquer ta recherche.</h2>
          {current && (
            <Link href="/mon-logement/dossier" className="mh-case-banner">
              <Thumb photo={current.listing?.photo} title={current.listing?.title ?? "Logement"} />
              <span>
                <small>Dossier actif</small>
                <strong>{current.listing?.title ?? "Mon dossier de location"}</strong>
                <span>{CASE_LABELS[current.status].label}{!current.is_complete && current.status === "open" ? " · dossier incomplet" : ""}</span>
              </span>
              <ChevronRight size={22} aria-hidden="true" />
            </Link>
          )}
        </>
      )}

      <div className="mh-tiles">
        <Tile href="/mon-logement/options" icon={<Clock3 size={22} />} tone="sand"
          badge={live.length > 0 && <span className="mh-badge tone-sand">Active</span>}
          value={live[0] ? <HoldCountdown expiresAt={live[0].expires_at} /> : "0"} title="Options 24 h"
          text={live.length > 0 ? `${live.length} ${plural(live.length, "option active", "options actives")}` : "Aucune option active"} />
        <Tile href="/mon-logement/visites" icon={<CalendarDays size={22} />} tone="blue"
          badge={activeVisits.length > 0 && <span className="mh-badge tone-blue">{activeVisits.length} / {MAX_ACTIVE_VISITS}</span>}
          value={activeVisits.length > 0 ? `${activeVisits.length} ${plural(activeVisits.length, "demande", "demandes")}` : `0 / ${MAX_ACTIVE_VISITS}`}
          title="Visites" text={visitText} />
        <Tile href={moveIn ? "/mon-logement/dossier" : "/mon-logement/emmenagement"} icon={<KeyRound size={22} />} tone={moveIn ? "teal" : "locked"}
          badge={!moveIn && <Lock size={16} className="mh-lock" aria-label="Verrouillé" />}
          value={moveIn ? "Ouvert" : "Verrouillé"} title="Emménagement"
          text={moveIn ? "Ton emménagement est en cours" : current ? "Après contrat et paiement intégral" : "Disponible après une location confirmée"} />
        <Tile href="/mon-logement/loyer" icon={<ReceiptText size={22} />} tone="locked"
          badge={<Lock size={16} className="mh-lock" aria-label="Verrouillé" />}
          value={moveIn ? "Après move-in" : "Verrouillé"} title="Suivi du loyer"
          text={moveIn ? "Échéancier, contrat et reçus" : "Disponible après ton emménagement"} />
      </div>
    </>
  );
}

export function MyHousingView() {
  const { state, retry } = useMyHousing();
  return <HousingGate state={state} retry={retry}>{(data) => <Hub data={data} />}</HousingGate>;
}
