"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CalendarX2, Loader2, X } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { cancelMyVisit, isActiveVisit, type MyVisit } from "../application/my-housing";

// "Changer la date" and "Annuler" for an active visit (requested, being confirmed or confirmed).
// New dates go through the visit form of the listing (?modifier=<id>), with the same rules as a new request.
export function VisitActions({ visit, onChanged, compact = false }: { visit: MyVisit; onChanged: () => Promise<void> | void; compact?: boolean }) {
  const t = useT();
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
      setError(cause instanceof Error && cause.message.includes("annulée") ? t(cause.message) : t("Impossible d’annuler la visite. Réessayez dans un instant."));
    } finally {
      setCancelling(false);
    }
  }

  return (
    <>
      <div className={`visit-actions hz-visit-actions${compact ? " is-compact" : ""}`}>
        {visit.listing.is_published && (
          <Link href={`/logements/${visit.listing.slug}/visite?modifier=${visit.id}`} className="visit-action-button">
            <CalendarClock size={compact ? 16 : 18} aria-hidden="true" />{t(visit.status === "confirmed" ? "Demander un changement de créneau" : "Changer la date")}
          </Link>
        )}
        <button type="button" className="visit-action-button is-danger" onClick={() => setAsking(true)} disabled={cancelling}>
          <CalendarX2 size={compact ? 16 : 18} aria-hidden="true" />{t(compact ? "Annuler" : "Annuler la visite")}
        </button>
      </div>
      {error && <p role="alert" className="auth-feedback error">{error}</p>}

      {asking && (
        <Dialog title={t("Annuler cette visite ?")} variant="sheet" icon={<CalendarX2 size={28} />} onClose={() => { if (!cancelling) setAsking(false); }}>
          <button type="button" className="sheet-close" onClick={() => setAsking(false)} disabled={cancelling} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text">
            {t(visit.status === "confirmed" ? "Votre rendez-vous pour « {title} » sera libéré." : "Votre demande pour « {title} » sera retirée.", { title: visit.listing.title })}{" "}
            {t("Une visite annulée avant le rendez-vous ne compte pas dans vos visites gratuites.")}
            {visit.listing.is_published && ` ${t("Vous pouvez aussi simplement changer la date.")}`}
          </p>
          <button type="button" className="danger-button dialog-button" onClick={cancel} disabled={cancelling}>
            {cancelling && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}{t("Oui, annuler la visite")}
          </button>
          {visit.listing.is_published && (
            <Link href={`/logements/${visit.listing.slug}/visite?modifier=${visit.id}`} className="secondary-button dialog-button">{t("Changer plutôt la date")}</Link>
          )}
          <button type="button" className="secondary-button dialog-button" onClick={() => setAsking(false)} disabled={cancelling}>{t("Garder ma visite")}</button>
        </Dialog>
      )}
    </>
  );
}
