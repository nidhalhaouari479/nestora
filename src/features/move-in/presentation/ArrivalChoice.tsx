"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { decideArrival } from "../application/move-in";
import { tunisToday, type Journey } from "../domain/journey";
import { MoveIcon, formatDay } from "./parts";

// Step 4 in progress: the date proposed by AlmaDwell, accepted or declined explicitly by the student.
export function ArrivalChoice({ leaseId, journey, refresh }: { leaseId: string | null; journey: Journey; refresh: () => Promise<void> }) {
  const t = useT();
  const locale = useIntlLocale();
  const moveIn = journey.moveIn;
  const proposed = moveIn?.arrival_proposed_at ? moveIn.appointment_date : null;
  const decision = proposed ? moveIn?.arrival_decision ?? null : null;
  const [rejecting, setRejecting] = useState(false);
  const [alternative, setAlternative] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"accept" | "reject" | null>(null);
  const today = tunisToday();

  async function send(kind: "accepted" | "rejected") {
    if (!leaseId || busy) return;
    if (kind === "rejected" && alternative) {
      if (alternative <= today) return setError(t("Choisissez une date future."));
      if (alternative === proposed) return setError(t("Choisissez une date différente de celle proposée."));
    }
    setBusy(kind === "accepted" ? "accept" : "reject");
    setError(null);
    try {
      await decideArrival(leaseId, kind, kind === "rejected" ? alternative : undefined, kind === "rejected" ? note.trim() : undefined);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Une erreur est survenue. Réessayez."));
    } finally {
      setBusy(null);
    }
  }

  const month = proposed ? new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(`${proposed}T12:00:00Z`)).replace(".", "") : "";
  const day = proposed ? String(Number(proposed.slice(8, 10))) : "";

  return (
    <section className="mv-arrival" aria-label={t("Décision sur votre date d’arrivée")}>
      <div className="mv-arrival-heading">
        <div className="mv-arrival-eyebrow"><span aria-hidden="true" />{t("Étape 4 · Rendez-vous d’emménagement")}</div>
        <h3>{proposed ? t("Votre date d’arrivée") : t("Préparons votre arrivée")}</h3>
        <p>{proposed
          ? t("Vérifiez cette proposition pour organiser la signature et la remise des clés lors du même rendez-vous.")
          : t("AlmaDwell prépare votre proposition de rendez-vous. Vous pourrez ensuite confirmer ou refuser cette date.")}</p>
      </div>
      {proposed && (
        <div className="mv-arrival-proposed">
          <div className="mv-arrival-tile" aria-hidden="true"><span>{month}</span><strong>{day}</strong></div>
          <div className="mv-arrival-copy">
            <span>{t("Date proposée par AlmaDwell")}</span>
            <strong>{formatDay(proposed, locale, true)}</strong>
            <small><MoveIcon name="calendar" />{t("Heure et lieu à préciser par AlmaDwell")}</small>
          </div>
        </div>
      )}
      {decision && (
        <div className={`mv-arrival-message ${decision}`} role="status">
          <span className="mv-arrival-message-icon" aria-hidden="true">{decision === "accepted" ? "✓" : "↻"}</span>
          <div>
            <strong>{decision === "accepted" ? t("Accord transmis") : t("Demande de nouvelle date")}</strong>
            <p>{decision === "accepted"
              ? t("Vous avez accepté cette proposition. La confirmation officielle d’AlmaDwell est encore attendue.")
              : t("Vous avez refusé cette proposition. AlmaDwell devra confirmer une nouvelle date.")}</p>
            {decision === "rejected" && moveIn?.arrival_alternative && (
              <p className="mv-arrival-alt">{t("Date souhaitée : {date}", { date: formatDay(moveIn.arrival_alternative, locale) })}</p>
            )}
          </div>
        </div>
      )}
      {proposed && !decision && !rejecting && (
        <div className="mv-arrival-actions">
          <div className="mv-arrival-hint">{t("Confirmez ou refusez la date proposée. Rien n’est accepté automatiquement.")}</div>
          <button type="button" className="mv-arrival-accept" onClick={() => void send("accepted")} disabled={busy !== null}>
            {busy === "accept" && <Loader2 className="spin-icon" size={16} aria-hidden="true" />}
            {t("Confirmer la date proposée")}<span aria-hidden="true">→</span>
          </button>
          <button type="button" className="mv-arrival-reject" onClick={() => { setRejecting(true); setError(null); }} aria-expanded={rejecting}>{t("Rejeter la date proposée")}</button>
          {error && <p className="mv-error" role="alert">{error}</p>}
        </div>
      )}
      {proposed && !decision && rejecting && (
        <div className="mv-arrival-alternative">
          <div>
            <strong>{t("Proposer une autre date")}</strong>
            <p>{t("Indiquez une date qui vous conviendrait. AlmaDwell vous proposera un nouveau rendez-vous.")}</p>
          </div>
          <label htmlFor="mv-alt-date">{t("Date souhaitée")} <span className="mv-optional">{t("(facultatif)")}</span></label>
          <input id="mv-alt-date" type="date" min={today} value={alternative} onChange={(event) => { setAlternative(event.target.value); setError(null); }} aria-invalid={Boolean(error)} />
          <label htmlFor="mv-alt-note">{t("Message")} <span className="mv-optional">{t("(facultatif)")}</span></label>
          <textarea id="mv-alt-note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("Ex. Disponible en fin de journée")} />
          {error && <p className="mv-error" role="alert">{error}</p>}
          <button type="button" className="mv-arrival-accept" onClick={() => void send("rejected")} disabled={busy !== null}>
            {busy === "reject" && <Loader2 className="spin-icon" size={16} aria-hidden="true" />}
            {t("Envoyer ma réponse")}<span aria-hidden="true">→</span>
          </button>
          <button type="button" className="mv-arrival-cancel" onClick={() => { setRejecting(false); setError(null); }}>{t("Annuler")}</button>
        </div>
      )}
      <p className="mv-arrival-footnote">{decision
        ? t("Votre dossier sera mis à jour dès qu’AlmaDwell aura traité votre réponse.")
        : t("La date définitive reste soumise à une validation officielle par AlmaDwell.")}</p>
    </section>
  );
}
