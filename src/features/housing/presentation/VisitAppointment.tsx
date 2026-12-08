"use client";

import type { MyVisit } from "../application/my-housing";

export function mapsLink(visit: MyVisit) {
  return visit.listing.maps_url
    ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", "))}`;
}

// Calendar file (.ics) and map link of a confirmed visit.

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
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AlmaDwell//Visite//FR", "BEGIN:VEVENT",
    `UID:${visit.id}@almadwell`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART:${icsStamp(visit.confirmed_date, visit.slot_start)}`,
    `DTEND:${icsStamp(visit.confirmed_date, visit.slot_end)}`,
    `SUMMARY:${escape(`Visite AlmaDwell · ${visit.listing.title}`)}`,
    `LOCATION:${escape([visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${escape(`Référence ${visit.reference}. Présentez-vous 5 minutes avant. ${mapsLink(visit)}`)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `visite-${visit.reference}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}
