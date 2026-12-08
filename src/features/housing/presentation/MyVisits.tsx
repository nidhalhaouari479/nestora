"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3, XCircle } from "lucide-react";
import { formatVisitDate } from "@/features/visits/application/visit-dates";
import { VISIT_LABELS, isActiveVisit, type MyVisit } from "../application/my-housing";
import { MAX_ACTIVE_VISITS, isPendingVisit, listDays, shortDate, useMyHousing } from "../application/use-my-housing";
import { HousingGate, Notice, Pill, Thumb } from "./HousingParts";
import { VisitQuotaNote } from "@/features/visits/presentation/VisitQuotaNote";
import { VisitActions } from "./VisitActions";

function VisitRow({ visit, onChanged }: { visit: MyVisit; onChanged: () => Promise<void> }) {
  const status = VISIT_LABELS[visit.status];
  const pending = isPendingVisit(visit);
  const subtitle = pending
    ? `Dates proposées : ${listDays(visit.proposed_slots.map((slot) => slot.date))}`
    : visit.confirmed_date
      ? `${shortDate(visit.confirmed_date)} · ${visit.slot_start}`
      : "";

  return (
    <li className="mh-card">
      <div className="mh-card-top">
        <Pill label={status.label} tone={pending ? "blue" : status.tone} />
        <small>{visit.reference}</small>
      </div>
      <Link href={`/mon-logement/visites/${visit.id}`} className="mh-card-head mh-card-link">
        <Thumb photo={visit.listing.photo} title={visit.listing.title} size="lg" />
        <div>
          <strong>{visit.listing.title}</strong>
          {subtitle && <span>{subtitle}</span>}
        </div>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>
      {pending && <p className="mh-strip tone-blue"><Clock3 size={16} aria-hidden="true" />Nous vérifions la disponibilité du propriétaire.</p>}
      {visit.status === "confirmed" && <p className="mh-strip tone-teal"><CalendarDays size={16} aria-hidden="true" />Adresse et accès Google Maps disponibles.</p>}
      {visit.status === "completed" && visit.confirmed_date && <p className="mh-strip tone-muted"><CalendarDays size={16} aria-hidden="true" />Visite effectuée le {formatVisitDate(visit.confirmed_date)}.</p>}
      {visit.status === "cancelled" && <p className="mh-strip tone-muted"><XCircle size={16} aria-hidden="true" />Demande annulée.</p>}
      <VisitActions visit={visit} onChanged={onChanged} compact />
    </li>
  );
}

export function MyVisits() {
  const { state, retry, refresh } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ visits }) => {
        const active = visits.filter((visit) => isActiveVisit(visit.status));
        const past = visits.filter((visit) => !isActiveVisit(visit.status));
        const free = Math.max(MAX_ACTIVE_VISITS - active.length, 0);
        return (
          <>
            <div className="mh-title-row">
              <div>
                <p className="eyebrow">{active.length} demande{active.length > 1 ? "s" : ""} active{active.length > 1 ? "s" : ""} sur {MAX_ACTIVE_VISITS}</p>
                <h1>Chaque visite reste indépendante.</h1>
              </div>
              <span className="mh-badge tone-blue">{free} place{free > 1 ? "s" : ""} libre{free > 1 ? "s" : ""}</span>
            </div>

            <VisitQuotaNote />

            {active.length === 0 ? (
              <section className="mh-card mh-card-empty">
                <p>Aucune demande de visite active. Choisis un logement et propose jusqu’à 3 jours.</p>
                <Link href="/explore" className="secondary-button">Explorer les logements</Link>
              </section>
            ) : (
              <ul className="mh-stack">{active.map((visit) => <VisitRow key={visit.id} visit={visit} onChanged={refresh} />)}</ul>
            )}

            {past.length > 0 && (
              <section aria-labelledby="mh-past-visits">
                <h2 id="mh-past-visits" className="mh-section-title">Historique</h2>
                <ul className="mh-stack">{past.map((visit) => <VisitRow key={visit.id} visit={visit} onChanged={refresh} />)}</ul>
              </section>
            )}

            <Notice tone="sand">Tu peux continuer à explorer. Tes demandes restent accessibles ici.</Notice>
          </>
        );
      }}
    </HousingGate>
  );
}
