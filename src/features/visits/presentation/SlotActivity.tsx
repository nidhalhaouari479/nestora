import { formatSlot, formatVisitDate, type SlotCounts, type VisitActivity } from "../application/visit-dates";

type Props = { activity: VisitActivity; date: string; slot: string };

function plural(count: number, word: string) {
  return `${count} ${word}${count > 1 ? "s" : ""}`;
}

function sum(entries: [string, SlotCounts][]) {
  return entries.reduce(
    (total, [, counts]) => ({ confirmed: total.confirmed + counts.confirmed, pending: total.pending + counts.pending }),
    { confirmed: 0, pending: 0 },
  );
}

// Real visit requests for this listing on the chosen day: before, on and after the chosen slot.
export function SlotActivity({ activity, date, slot }: Props) {
  const hour = Number.parseInt(slot, 10);
  const day = Object.entries(activity[date] ?? {});
  const before = sum(day.filter(([h]) => Number(h) < hour));
  const after = sum(day.filter(([h]) => Number(h) > hour));
  const same = sum(day.filter(([h]) => Number(h) === hour));
  const sameTotal = same.confirmed + same.pending;
  const titleId = `slot-activity-${date}`;

  return (
    <section className="slot-activity" aria-labelledby={titleId} aria-live="polite">
      <h2 id={titleId}>Activité autour de ce créneau</h2>
      <p className="slot-activity-lead">
        {formatVisitDate(date)} · {formatSlot(slot)} — demandes de visite confirmées et en attente pour ce logement, ce jour-là.
      </p>
      <div className="slot-activity-grid">
        {[
          { label: "Avant", counts: before },
          { label: "Après", counts: after },
        ].map(({ label, counts }) => (
          <div key={label} className="slot-activity-tile">
            <strong>{label} : {plural(counts.confirmed + counts.pending, "demande")}</strong>
            <span>{plural(counts.confirmed, "confirmée")} · {counts.pending} en attente</span>
          </div>
        ))}
      </div>
      <p className="slot-activity-note">
        {sameTotal === 0
          ? "Aucune autre demande sur ce créneau."
          : `Sur ce créneau : ${plural(sameTotal, "autre demande")} (${same.confirmed} confirmée${same.confirmed > 1 ? "s" : ""} · ${same.pending} en attente).`}
      </p>
    </section>
  );
}
