"use client";

import { CalendarDays, CalendarPlus, Clock3, MapPin, Navigation } from "lucide-react";
import { formatVisitDate } from "@/features/visits/application/visit-dates";
import type { MyVisit } from "../application/my-housing";

export function mapsLink(visit: MyVisit) {
  return visit.listing.maps_url
    ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", "))}`;
}

// Tunis wall-clock time → UTC timestamp for the .ics file (Tunisia stays on UTC+1 all year).
function icsStamp(date: string, time: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day, hours - 1, minutes));
  return utc.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function downloadCalendar(visit: MyVisit) {
  if (!visit.confirmed_date) return;
  const escape = (value: string) => value.replace(/[\\,;]/g, (match) => `\\${match}`);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nestora//Visite//FR", "BEGIN:VEVENT",
    `UID:${visit.id}@nestora`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART:${icsStamp(visit.confirmed_date, visit.slot_start)}`,
    `DTEND:${icsStamp(visit.confirmed_date, visit.slot_end)}`,
    `SUMMARY:${escape(`Visite Nestora · ${visit.listing.title}`)}`,
    `LOCATION:${escape([visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${escape(`Référence ${visit.reference}. Présente-toi 5 minutes avant. ${mapsLink(visit)}`)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `visite-${visit.reference}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

// Confirmed appointment shown directly: date, time, address, Google Maps and calendar.
export function VisitAppointment({ visit, actions = true }: { visit: MyVisit; actions?: boolean }) {
  if (!visit.confirmed_date) return null;
  const address = [visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", ") || "Adresse communiquée par notre équipe";
  const done = visit.status === "completed";

  return (
    <section className={`va-card${done ? " is-done" : ""}`} aria-labelledby="va-title">
      <header className="va-head">
        <span className="va-badge">{done ? "Visite effectuée" : "Rendez-vous confirmé"}</span>
        <small>Réf. {visit.reference}</small>
      </header>
      <h2 id="va-title" className="sr-only">Ton rendez-vous</h2>

      <div className="va-when">
        <span className="va-icon" aria-hidden="true"><CalendarDays size={22} /></span>
        <p>
          <strong>{formatVisitDate(visit.confirmed_date)}</strong>
          <span><Clock3 size={14} aria-hidden="true" />{visit.slot_start} – {visit.slot_end}</span>
        </p>
      </div>

      <a className="va-where" href={mapsLink(visit)} target="_blank" rel="noreferrer">
        <span className="va-icon" aria-hidden="true"><MapPin size={22} /></span>
        <p>
          <strong>{address}</strong>
          <span>{visit.listing.title}</span>
        </p>
        <span className="va-maps"><Navigation size={14} aria-hidden="true" />Itinéraire</span>
      </a>

      {!done && <p className="va-tip">Présente-toi 5 minutes avant le rendez-vous avec ta pièce d’identité.</p>}

      {actions && !done && (
        <div className="va-actions">
          <button type="button" className="primary-button" onClick={() => downloadCalendar(visit)}><CalendarPlus size={18} aria-hidden="true" />Ajouter à mon agenda</button>
          <a href={mapsLink(visit)} target="_blank" rel="noreferrer" className="secondary-button"><MapPin size={18} aria-hidden="true" />Ouvrir Google Maps</a>
        </div>
      )}
    </section>
  );
}
