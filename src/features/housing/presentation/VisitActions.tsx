"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CalendarX2, Loader2, X } from "lucide-react";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { cancelMyVisit, isActiveVisit, type MyVisit } from "../application/my-housing";

// "Changer la date" and "Annuler" for an active visit (requested, being confirmed or confirmed).
// New dates go through the visit form of the listing (?modifier=<id>), with the same rules as a new request.
export function VisitActions({ visit, onChanged, compact = false }: { visit: MyVisit; onChanged: () => Promise<void> | void; compact?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!isActiveVisit(visit.status)) return null;

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      await cancelMyVisit(visit.id);
      setAsking(false);
      await onChanged();
    } catch (cause) {
      setAsking(false);
      setError(cause instanceof Error && cause.message.includes("annulée") ? cause.message : "Impossible d’annuler la visite. Réessaie dans un instant.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <>
      <div className={`visit-actions${compact ? " is-compact" : ""}`}>
        {visit.listing.is_published && (
          <Link href={`/logements/${visit.listing.slug}/visite?modifier=${visit.id}`} className="visit-action-button">
            <CalendarClock size={compact ? 16 : 18} aria-hidden="true" />Changer la date
          </Link>
        )}
        <button type="button" className="visit-action-button is-danger" onClick={() => setAsking(true)} disabled={cancelling}>
          <CalendarX2 size={compact ? 16 : 18} aria-hidden="true" />{compact ? "Annuler" : "Annuler la visite"}
        </button>
      </div>
      {error && <p role="alert" className="auth-feedback error">{error}</p>}

      {asking && (
        <Dialog title="Annuler cette visite ?" variant="sheet" icon={<CalendarX2 size={28} />} onClose={() => { if (!cancelling) setAsking(false); }}>
          <button type="button" className="sheet-close" onClick={() => setAsking(false)} disabled={cancelling} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text">
            {visit.status === "confirmed"
              ? `Ton rendez-vous pour « ${visit.listing.title} » sera libéré.`
              : `Ta demande pour « ${visit.listing.title} » sera retirée.`}{" "}
            Une visite annulée avant le rendez-vous ne compte pas dans tes visites gratuites.
            {visit.listing.is_published && " Tu peux aussi simplement changer la date."}
          </p>
          <button type="button" className="danger-button dialog-button" onClick={cancel} disabled={cancelling}>
            {cancelling && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}Oui, annuler la visite
          </button>
          {visit.listing.is_published && (
            <Link href={`/logements/${visit.listing.slug}/visite?modifier=${visit.id}`} className="secondary-button dialog-button">Changer plutôt la date</Link>
          )}
          <button type="button" className="secondary-button dialog-button" onClick={() => setAsking(false)} disabled={cancelling}>Garder ma visite</button>
        </Dialog>
      )}
    </>
  );
}
