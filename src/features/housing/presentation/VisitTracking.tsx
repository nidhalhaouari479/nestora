"use client";

import Link from "next/link";
import { VisitAppointment } from "./VisitAppointment";
import { formatVisitDate } from "@/features/visits/application/visit-dates";
import { VISIT_LABELS, formatDateTime, type MyVisit } from "../application/my-housing";
import { VisitActions } from "./VisitActions";
import { dayPart, isPendingVisit, listDays, shortDate, useMyHousing } from "../application/use-my-housing";
import { HousingGate, Notice, Pill, Thumb, Timeline, type Step } from "./HousingParts";

function steps(visit: MyVisit): Step[] {
  const count = visit.proposed_slots.length;
  const pending = isPendingVisit(visit);
  const done = visit.status === "confirmed" || visit.status === "completed";
  return [
    {
      title: `${count} date${count > 1 ? "s" : ""} reçue${count > 1 ? "s" : ""}`,
      text: listDays(visit.proposed_slots.map((slot) => slot.date)),
      state: "done",
    },
    {
      title: "Disponibilité du propriétaire",
      text: done ? "Créneau validé avec le propriétaire" : "Vérification en cours par notre équipe",
      state: pending ? "current" : done ? "done" : "todo",
      aside: pending ? <span className="mh-step-tag">En cours</span> : undefined,
    },
    {
      title: "Rendez-vous final",
      text: done && visit.confirmed_date
        ? `${formatVisitDate(visit.confirmed_date)} · ${visit.slot_start} – ${visit.slot_end}`
        : "Date, heure et adresse à confirmer",
      state: visit.status === "completed" ? "done" : visit.status === "confirmed" ? "current" : "todo",
    },
  ];
}

function Tracking({ visit, onCancelled }: { visit: MyVisit; onCancelled: () => Promise<void> }) {
  const status = VISIT_LABELS[visit.status];
  const pending = isPendingVisit(visit);

  const heading = pending
    ? { title: "Nous organisons ton rendez-vous.", text: `Tes ${visit.proposed_slots.length > 1 ? `${visit.proposed_slots.length} disponibilités sont enregistrées` : "disponibilité est enregistrée"}. La confirmation finale sera ajoutée ici.` }
    : visit.status === "confirmed"
      ? { title: "Ton rendez-vous est confirmé.", text: "Voici la date, l’heure et l’adresse de ta visite. Ajoute-la à ton agenda pour ne pas l’oublier." }
      : visit.status === "completed"
        ? { title: "Visite effectuée.", text: "Tu peux poser une option ou réserver ce logement depuis sa fiche." }
        : { title: "Demande annulée.", text: "Cette demande ne compte plus dans tes visites actives." };

  return (
    <>
      <section className="mh-card mh-card-head">
        <Thumb photo={visit.listing.photo} title={visit.listing.title} size="lg" />
        <div>
          <Pill label={pending ? "En cours" : status.label} tone={pending ? "blue" : status.tone} />
          <strong>{visit.listing.title}</strong>
          <span>Demande {visit.reference}</span>
        </div>
      </section>

      <h1 className="mh-big-title">{heading.title}</h1>
      <p className="mh-lead">{heading.text}</p>

      {(visit.status === "confirmed" || visit.status === "completed") && <VisitAppointment visit={visit} />}

      {visit.status !== "cancelled" && <section className="mh-card"><Timeline steps={steps(visit)} label="Suivi de la visite" /></section>}

      {/* Once the appointment is set (confirmed or done), the proposed dates no longer matter. */}
      {visit.status !== "confirmed" && visit.status !== "completed" && (
        <section className="mh-card" aria-labelledby="mh-dispos">
          <h2 id="mh-dispos" className="eyebrow">Tes disponibilités</h2>
          <ul className="mh-chips">
            {visit.proposed_slots.map((slot) => (
              <li key={slot.date} title={`${slot.start} – ${slot.end}`}>{shortDate(slot.date)} · {dayPart(slot.start)} <small>{slot.start}</small></li>
            ))}
          </ul>
        </section>
      )}

      {visit.status === "completed" && visit.listing.is_published && <Link href={`/logements/${visit.listing.slug}`} className="primary-button mh-cta">Revoir le logement</Link>}

      <Notice tone="teal">Cette demande ne bloque pas le reste de l’app : tu peux continuer à explorer.</Notice>

      <VisitActions visit={visit} onChanged={onCancelled} />

      <div className="mh-foot">
        <small>Demandée le {formatDateTime(visit.created_at)}</small>
      </div>

    </>
  );
}

export function VisitTracking({ id }: { id: string }) {
  const { state, retry, refresh } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ visits }) => {
        const visit = visits.find((item) => item.id === id);
        if (!visit) {
          return (
            <div className="empty-state">
              <p>Cette demande de visite est introuvable.</p>
              <Link href="/mon-logement/visites" className="secondary-button">Mes visites</Link>
            </div>
          );
        }
        return <Tracking visit={visit} onCancelled={refresh} />;
      }}
    </HousingGate>
  );
}
