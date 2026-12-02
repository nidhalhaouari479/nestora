"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarX2, Loader2, X } from "lucide-react";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { VisitAppointment } from "./VisitAppointment";
import { formatVisitDate } from "@/features/visits/application/visit-dates";
import { VISIT_LABELS, cancelMyVisit, formatDateTime, isActiveVisit, type MyVisit } from "../application/my-housing";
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
  const [cancelling, setCancelling] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = VISIT_LABELS[visit.status];
  const pending = isPendingVisit(visit);

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      await cancelMyVisit(visit.id);
      setAsking(false);
      await onCancelled();
    } catch (cause) {
      setAsking(false);
      setError(cause instanceof Error && cause.message.includes("annulée") ? cause.message : "Impossible d’annuler la visite. Réessaie dans un instant.");
    } finally {
      setCancelling(false);
    }
  }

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

      <section className="mh-card" aria-labelledby="mh-dispos">
        <h2 id="mh-dispos" className="eyebrow">Tes disponibilités</h2>
        <ul className="mh-chips">
          {visit.proposed_slots.map((slot) => (
            <li key={slot.date} title={`${slot.start} – ${slot.end}`}>{shortDate(slot.date)} · {dayPart(slot.start)} <small>{slot.start}</small></li>
          ))}
        </ul>
      </section>

      {visit.status === "completed" && visit.listing.is_published && <Link href={`/logements/${visit.listing.slug}`} className="primary-button mh-cta">Revoir le logement</Link>}

      {error && <p role="alert" className="auth-feedback error">{error}</p>}
      <Notice tone="teal">Cette demande ne bloque pas le reste de l’app : tu peux continuer à explorer.</Notice>

      {isActiveVisit(visit.status) && (
        <button type="button" className="visit-cancel-button" onClick={() => setAsking(true)} disabled={cancelling}>
          <CalendarX2 size={18} aria-hidden="true" />Annuler la visite
        </button>
      )}

      <div className="mh-foot">
        <small>Demandée le {formatDateTime(visit.created_at)}</small>
      </div>

      {asking && (
        <Dialog title="Annuler cette visite ?" variant="sheet" icon={<CalendarX2 size={28} />} onClose={() => { if (!cancelling) setAsking(false); }}>
          <button type="button" className="sheet-close" onClick={() => setAsking(false)} disabled={cancelling} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text">
            {visit.status === "confirmed"
              ? `Ton rendez-vous pour « ${visit.listing.title} » sera libéré.`
              : `Ta demande pour « ${visit.listing.title} » sera retirée.`}{" "}
            Une visite annulée avant le rendez-vous ne compte pas dans tes visites gratuites.
          </p>
          <button type="button" className="danger-button dialog-button" onClick={cancel} disabled={cancelling}>
            {cancelling && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Oui, annuler la visite
          </button>
          <button type="button" className="secondary-button dialog-button" onClick={() => setAsking(false)} disabled={cancelling}>Garder ma visite</button>
        </Dialog>
      )}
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
