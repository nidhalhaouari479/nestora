"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BookmarkCheck, CalendarDays, CalendarX2, Check, ChevronRight, Clock3, Compass, Hourglass, House, Info, Layers, Loader2 } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { Dialog } from "@/features/holds/presentation/Dialog";
import {
  chooseVisitAlternative, declineVisitBooking, isMissingFeature, slotTime, visitDisplayTime, visitHistoryKind,
  type MyCase, type MyVisit, type VisitHistoryKind, type VisitSlot,
} from "../application/my-housing";
import { dayNumber, longDay, monthShort, shortDay, weekday } from "../application/visit-format";
import { moveProgress, useMyHousing } from "../application/use-my-housing";
import { HousingGate, HzHeader, HzLocation, HzPhoto } from "./HousingParts";
import { VisitActions } from "./VisitActions";
import { ConfirmedVisitView } from "./VisitConfirmed";
import { HzSheet } from "./HzSheet";

function PendingProperty({ visit }: { visit: MyVisit }) {
  const t = useT();
  return (
    <section className="hz-pending-property" aria-label={t("Logement concerné")}>
      <HzPhoto photo={visit.listing.photo} className="hz-pending-photo" />
      <div>
        <span className="hz-kicker">{t("Votre logement à visiter")}</span>
        <h2>{visit.listing.title}</h2>
        <HzLocation neighborhood={visit.listing.neighborhood} city={visit.listing.city} />
      </div>
    </section>
  );
}

const RANKS = ["1er choix", "2e choix", "3e choix"];

// Request sent, waiting for the owner / the team to confirm one of the proposed slots.
function PendingVisit({ visit, refresh }: { visit: MyVisit; refresh: () => Promise<void> }) {
  const t = useT();
  const locale = useIntlLocale();
  const count = visit.proposed_slots.length;
  return (
    <div className="hz-pending">
      <HzHeader title="Suivi de ma visite" subtitle="Chaque étape, jusqu’à votre rendez-vous." back="/mon-logement/visites" crumb="Mes visites" />
      <div className="hz-body">
        <section className="hz-request" aria-labelledby="hz-request-title">
          <div className="hz-request-top">
            <span className="hz-request-emblem" aria-hidden="true"><Hourglass size={22} /><i /></span>
            <div>
              <span className="hz-kicker">{t("Demande transmise")}</span>
              <h2 id="hz-request-title">{t("En attente de confirmation")}</h2>
            </div>
          </div>
          <p className="hz-request-copy">{t("Vos disponibilités ont été envoyées. Le propriétaire doit encore confirmer un créneau.")}</p>
          <ol className="hz-request-steps" aria-label={t("Suivi de la demande")}>
            <li className="done"><span className="hz-request-node" aria-hidden="true"><Check size={15} /></span><strong>{t("Envoyée")}</strong></li>
            <li className="current" aria-current="step"><span className="hz-request-node" aria-hidden="true"><Clock3 size={15} /></span><strong>{t("En attente")}</strong></li>
            <li><span className="hz-request-node" aria-hidden="true"><CalendarDays size={15} /></span><strong>{t("Confirmée")}</strong></li>
          </ol>
        </section>

        <PendingProperty visit={visit} />

        <section className="hz-agenda" aria-labelledby="hz-agenda-title">
          <div className="hz-agenda-heading">
            <div>
              <span className="hz-kicker">{t("Vos disponibilités")}</span>
              <h3 id="hz-agenda-title">{t(count === 1 ? "Votre préférence" : "Vos {n} préférences", { n: count })}</h3>
            </div>
            <span className="hz-agenda-icon" aria-hidden="true"><CalendarDays size={20} /></span>
          </div>
          <p className="hz-agenda-intro">{t("Créneaux transmis, par ordre de priorité.")}</p>
          <ol className="hz-agenda-list">
            {visit.proposed_slots.map((slot, index) => {
              const ms = slotTime(slot);
              return (
                <li key={`${slot.date}-${slot.start}`} className={`hz-agenda-item${index === 0 ? " first" : ""}`}>
                  <span className="hz-agenda-rank" aria-label={t("Préférence {n}", { n: index + 1 })}>{index + 1}</span>
                  <span className="hz-agenda-date" aria-hidden="true"><strong>{dayNumber(ms, locale)}</strong><span>{monthShort(ms, locale)}</span></span>
                  <span className="hz-agenda-slot">
                    <span className="hz-agenda-priority">{t(RANKS[index] ?? "Choix {n}", { n: index + 1 })}</span>
                    <strong>{weekday(ms, locale)}</strong>
                    <span className="hz-agenda-time">{slot.start} <span>–</span> {slot.end}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <VisitActions visit={visit} onChanged={refresh} />
        <Link className="hz-return" href="/mon-logement/visites"><ArrowLeft size={17} aria-hidden="true" />{t("Retour à mes visites")}</Link>
      </div>
    </div>
  );
}

// The team proposed two other slots: the student picks one and the visit is confirmed.
function VisitAlternatives({ visit, refresh }: { visit: MyVisit; refresh: () => Promise<void> }) {
  const t = useT();
  const locale = useIntlLocale();
  const [choice, setChoice] = useState<VisitSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slots = visit.alternative_slots ?? [];

  async function confirm() {
    if (!choice || busy) return;
    setBusy(true);
    setError(null);
    try {
      await chooseVisitAlternative(visit.id, choice);
      await refresh();
    } catch (cause) {
      setError(isMissingFeature(cause) ? t("Cette fonctionnalité sera bientôt disponible.") : cause instanceof Error ? t(cause.message) : t("Impossible de confirmer ce créneau. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <HzHeader title="Un autre créneau ?" subtitle="Le propriétaire vous propose deux nouvelles disponibilités." back="/mon-logement/visites" crumb="Mes visites" />
      <div className="hz-body">
        <PendingProperty visit={visit} />
        <section className="hz-slots" aria-labelledby="hz-slots-title">
          <h3 id="hz-slots-title">{t("Créneaux proposés")}</h3>
          <p>{t("Sélectionnez le rendez-vous qui vous convient.")}</p>
          {slots.map((slot, index) => {
            const selected = choice?.date === slot.date && choice.start === slot.start;
            return (
              <button key={`${slot.date}-${slot.start}`} type="button" className={`hz-alt-slot${selected ? " selected" : ""}`} aria-pressed={selected} onClick={() => setChoice(slot)}>
                <span className="hz-alt-number" aria-hidden="true">{index + 1}</span>
                <span><strong>{longDay(slotTime(slot), locale)}</strong><small>{slot.start} – {slot.end}</small></span>
                <span aria-hidden="true">{selected ? <Check size={18} /> : <CalendarDays size={18} />}</span>
              </button>
            );
          })}
        </section>
        {error && <p role="alert" className="hz-error">{error}</p>}
        <button type="button" className="hz-action" onClick={confirm} disabled={!choice || busy}>
          {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Confirmer cette visite")}<ArrowRight size={17} aria-hidden="true" />
        </button>
        <Link href="/mon-logement/visites" className="hz-action outline">{t("Retour à mes visites")}</Link>
        <VisitActions visit={visit} onChanged={refresh} compact />
      </div>
    </>
  );
}

const OUTCOME_COPY: Record<VisitHistoryKind, { icon: typeof Compass; title: string; text: string; flag?: string }> = {
  reserved: { icon: House, title: "Réservation confirmée", text: "Votre réservation est confirmée. Retrouvez la suite de votre parcours logement." },
  search: { icon: Compass, title: "Votre recherche continue", text: "Vous avez choisi de ne pas poursuivre avec ce logement. D’autres logements restent à découvrir." },
  interested: { icon: BookmarkCheck, title: "Ce logement vous plaît ?", text: "Vous pouvez poursuivre votre réservation, sous réserve de disponibilité.", flag: "Aucune réservation confirmée" },
  verifying: { icon: Clock3, title: "Réservation en vérification", text: "Votre demande est en cours de vérification. La réservation n’est pas encore confirmée.", flag: "Validation en attente" },
  cancelled: { icon: CalendarX2, title: "Visite annulée", text: "Nous sommes désolés pour ce changement et la gêne occasionnée." },
};

// « Votre décision » — the student does not want to book this house.
function DeclineDialog({ visit, onClose, onDone }: { visit: MyVisit; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await declineVisitBooking(visit.id);
      await onDone();
      onClose();
    } catch (cause) {
      setError(isMissingFeature(cause) ? t("Cette fonctionnalité sera bientôt disponible.") : cause instanceof Error ? t(cause.message) : t("Impossible d’enregistrer votre choix. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t("Votre décision")} variant="sheet" onClose={busy ? () => undefined : onClose}>
      <div className="hz-outcome-panel search">
        <span className="hz-outcome-emblem" aria-hidden="true"><Compass size={28} /></span>
        <h3>{t("Continuer votre recherche ?")}</h3>
        <p>{t("Votre visite restera dans l’historique. Vous indiquerez simplement que vous ne souhaitez pas réserver ce logement.")}</p>
      </div>
      {error && <p role="alert" className="hz-error">{error}</p>}
      <div className="hz-outcome-actions">
        <button type="button" className="hz-action" onClick={confirm} disabled={busy}>
          {busy && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Confirmer mon choix")}
        </button>
        <button type="button" className="hz-quiet" onClick={onClose} disabled={busy}>{t("Revenir")}</button>
      </div>
    </Dialog>
  );
}

// Completed or cancelled visit: what happened and what the student can do next.
function VisitOutcomeView({ visit, cases, refresh }: { visit: MyVisit; cases: MyCase[]; refresh: () => Promise<void> }) {
  return (
    <>
      <HzHeader title="Détail de la visite" back="/mon-logement/visites?tab=historique" crumb="Mes visites" />
      <div className="hz-body"><VisitOutcomeContent visit={visit} cases={cases} refresh={refresh} /></div>
    </>
  );
}

// « Historique » of Mes visites: the same detail in a bottom sheet, without leaving the list.
export function VisitHistorySheet({ visit, cases, refresh, onClose }: { visit: MyVisit; cases: MyCase[]; refresh: () => Promise<void>; onClose: () => void }) {
  return (
    <HzSheet title="Détail de la visite" onClose={onClose}>
      <VisitOutcomeContent visit={visit} cases={cases} refresh={refresh} onClose={onClose} />
    </HzSheet>
  );
}

function VisitOutcomeContent({ visit, cases, refresh, onClose }: { visit: MyVisit; cases: MyCase[]; refresh: () => Promise<void>; onClose?: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const [declining, setDeclining] = useState(false);
  const kind = visitHistoryKind(visit);
  const copy = OUTCOME_COPY[kind];
  const Icon = copy.icon;
  const when = visitDisplayTime(visit);
  const linked = cases.find((item) => item.id === visit.booking?.case_id);
  const progress = linked ? moveProgress(linked) : null;
  const bookable = kind === "interested" && visit.listing.is_published;

  return (
    <>
        {kind !== "cancelled" && <div className="hz-visit-status"><span><Check size={13} aria-hidden="true" />{t("Visite effectuée")}</span></div>}
        <section className={`hz-outcome-panel ${kind}`}>
          <span className="hz-outcome-emblem" aria-hidden="true"><Icon size={28} /></span>
          <h2>{t(copy.title)}</h2>
          {copy.flag && <span className="hz-outcome-flag">{t(copy.flag)}</span>}
          <p>{t(copy.text)}</p>
        </section>

        <div className="hz-outcome-property">
          <HzPhoto photo={visit.listing.photo} className="hz-outcome-photo" />
          <div>
            <h3>{visit.listing.title}</h3>
            <HzLocation neighborhood={visit.listing.neighborhood} city={visit.listing.city} />
            <span className="hz-outcome-date"><CalendarDays size={14} aria-hidden="true" />{shortDay(when, locale)} · {visit.confirmed_date ? `${visit.slot_start} – ${visit.slot_end}` : visit.proposed_slots[0] ? `${visit.proposed_slots[0].start} – ${visit.proposed_slots[0].end}` : ""}</span>
          </div>
        </div>

        {kind === "reserved" && (
          <Link href="/mon-logement/emmenagement" className="hz-outcome-next">
            <span className="hz-nexticon" aria-hidden="true"><Layers size={19} /></span>
            <span className="hz-nextcopy">
              <strong>{t("Votre emménagement")}</strong>
              <small>{progress && progress.step > 0 ? t("Reprendre votre dossier en cours · Étape {n} sur 6", { n: progress.step }) : t("Reprendre votre dossier en cours")}</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}

        {kind === "cancelled" && (
          <div className="hz-outcome-reason">
            <div className="hz-reason-heading"><strong>{t("Motif de l’annulation")}</strong></div>
            <p className="hz-reason-copy">
              <Info size={17} aria-hidden="true" />
              <span>{visit.cancel_reason || (visit.cancelled_by_student ? t("Vous avez annulé cette visite.") : t("Le motif n’a pas encore été renseigné."))}</span>
            </p>
          </div>
        )}

        {kind === "interested" && !visit.listing.is_published && (
          <p className="hz-booking-notice"><Info size={16} aria-hidden="true" /><span>{t("Ce logement n’est plus disponible à la réservation.")}</span></p>
        )}

        <div className="hz-outcome-actions">
          {kind === "reserved" && <Link href="/mon-logement/emmenagement" className="hz-action">{t("Suivre mon emménagement")}<ChevronRight size={17} aria-hidden="true" /></Link>}
          {(kind === "search" || (kind === "interested" && !bookable)) && <Link href="/explore" className="hz-action">{t("Découvrir d’autres logements")}<ChevronRight size={17} aria-hidden="true" /></Link>}
          {bookable && (
            <>
              <button type="button" className="hz-action" onClick={() => router.push(`/mon-logement/visites/${visit.id}/reserver`)}>{t("Confirmer ma réservation")}<ChevronRight size={17} aria-hidden="true" /></button>
              <button type="button" className="hz-quiet" onClick={() => setDeclining(true)}>{t("Je ne souhaite plus réserver")}</button>
            </>
          )}
          {kind === "verifying" && <Link href={`/mon-logement/visites/${visit.id}/paiement`} className="hz-action">{t("Suivre ma demande")}<ChevronRight size={17} aria-hidden="true" /></Link>}
          {kind === "cancelled" && (onClose
            ? <button type="button" className="hz-action outline" onClick={onClose}>{t("Fermer")}</button>
            : <Link href="/mon-logement/visites?tab=historique" className="hz-action outline">{t("Retour à mes visites")}</Link>)}
        </div>
      {declining && <DeclineDialog visit={visit} onClose={() => setDeclining(false)} onDone={refresh} />}
    </>
  );
}

export function VisitNotFound() {
  const t = useT();
  return (
    <>
      <HzHeader title="Mes visites" back="/mon-logement/visites" />
      <div className="hz-body">
        <section className="hz-empty">
          <span className="hz-emblem" aria-hidden="true"><CalendarX2 size={26} /></span>
          <h2>{t("Cette demande de visite est introuvable.")}</h2>
          <Link href="/mon-logement/visites" className="hz-action">{t("Retour à mes visites")}</Link>
        </section>
      </div>
    </>
  );
}

export function VisitTracking({ id }: { id: string }) {
  const { state, retry, refresh } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ visits, cases }) => {
        const visit = visits.find((item) => item.id === id);
        if (!visit) return <VisitNotFound />;
        if (visit.status === "confirmed") return <ConfirmedVisitView visit={visit} onChanged={refresh} />;
        if (visit.status === "slot_confirmation" && (visit.alternative_slots?.length ?? 0) > 0) return <VisitAlternatives visit={visit} refresh={refresh} />;
        if (visit.status === "requested" || visit.status === "slot_confirmation") return <PendingVisit visit={visit} refresh={refresh} />;
        return <VisitOutcomeView visit={visit} cases={cases} refresh={refresh} />;
      }}
    </HousingGate>
  );
}
