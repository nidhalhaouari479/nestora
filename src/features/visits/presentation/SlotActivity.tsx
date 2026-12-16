"use client";

import { useT } from "@/shared/i18n/client";
import type { SlotCounts, VisitActivity } from "../application/visit-dates";

type Props = { activity: VisitActivity; date: string | null; slot: string | null };

function sum(entries: [string, SlotCounts][]) {
  return entries.reduce((total, [, counts]) => total + counts.confirmed + counts.pending, 0);
}

// Real visit requests for this listing in the 3 hours before and after the chosen slot (confirmed + pending).
export function SlotActivity({ activity, date, slot }: Props) {
  const t = useT();
  const hour = slot ? Number.parseInt(slot, 10) : null;
  const day = date ? Object.entries(activity[date] ?? {}) : [];
  const before = hour === null ? null : sum(day.filter(([h]) => Number(h) < hour && Number(h) >= hour - 3));
  const after = hour === null ? null : sum(day.filter(([h]) => Number(h) > hour && Number(h) <= hour + 3));

  return (
    <section className="vr-activity" aria-labelledby="vr-activity-title" aria-live="polite">
      <h4 id="vr-activity-title">{t("Activité autour de ce créneau")}</h4>
      <p className="vr-activity-note">{t("Demandes confirmées et en attente pour ce logement. Ces compteurs n’affectent pas la disponibilité.")}</p>
      <div className="vr-activity-grid">
        {[{ label: "Visites dans les 3 h avant", value: before }, { label: "Visites dans les 3 h après", value: after }].map(({ label, value }) => (
          <div key={label}><strong>{value === null ? "—" : value}</strong>{t(value === null ? "Choisissez un créneau." : label)}</div>
        ))}
      </div>
    </section>
  );
}
