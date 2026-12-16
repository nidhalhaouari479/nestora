"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CalendarDays, Check, Clock3, History, Info, Loader2, MapPinned, Search, X } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { dayTime } from "@/features/housing/application/visit-format";
import { HzHeader } from "@/features/housing/presentation/HousingParts";
import { HzSheet } from "@/features/housing/presentation/HzSheet";
import { FINAL_WINDOW_MS, formatDuration, releaseHold, useRemaining, type HoldDetail } from "../application/holds";
import { HoldListingCard } from "./HoldListingCard";
import { Dialog } from "./Dialog";
import { HoldStatusGate } from "./HoldStatusGate";
import { useHold } from "./useHold";

const DAY_MS = 24 * 3_600_000;
const SUSPENSION_MS = 48 * 3_600_000;

function ListingCard({ hold }: { hold: HoldDetail }) {
  const { listing } = hold;
  return (
    <HoldListingCard title={listing.title} neighborhood={listing.neighborhood} city={listing.city}
      priceTnd={listing.sale_price_tnd ?? listing.price_tnd} walkMinutes={listing.walk_minutes}
      verified={listing.verified_onsite} photo={listing.photo} />
  );
}

// Active option: ring countdown, H−3 deadline, choose the next step or release (prototype « Mon option »).
function ActiveHold({ hold, offset, onChanged }: { hold: HoldDetail; offset: number; onChanged: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const remaining = useRemaining(hold.expires_at, offset, 15_000);
  const [sheet, setSheet] = useState<"release" | "confirm" | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const final = remaining <= FINAL_WINDOW_MS;
  const deg = Math.min(360, (remaining / DAY_MS) * 360);
  const elapsed = Math.min(100, Math.max(0, 100 - (remaining / DAY_MS) * 100));
  const decideBy = Date.parse(hold.expires_at) - FINAL_WINDOW_MS;

  // The deadline passed while the page was open: reload to show the expired screen.
  useEffect(() => {
    if (remaining === 0) onChanged();
  }, [remaining, onChanged]);

  async function release() {
    setReleasing(true);
    setError(null);
    try {
      await releaseHold(hold.id);
      setSheet(null);
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Impossible de libérer l’option."));
      setSheet(null);
    } finally {
      setReleasing(false);
    }
  }

  return (
    <>
      <ListingCard hold={hold} />
      <div className="hz-body">
        <section className={`hz-option-hero${final ? " final" : ""}`} aria-live="polite">
          <div className="hz-pill-row">
            <span>{t(final ? "Délai de décision dépassé" : "Option non exclusive")}</span>
            <span>{t("{n} / {total} options actives", { n: hold.active_count, total: hold.slots_total })}</span>
          </div>
          <h1>{t(final ? "Votre option se termine bientôt" : "Option active")}</h1>
          <div className="hz-timer-wrap">
            <span className="hz-ring" style={{ background: `conic-gradient(${final ? "#c88d42" : "#c89036"} 0deg ${deg}deg, rgba(204,158,80,.2) ${deg}deg 360deg)` }} aria-hidden="true">
              <span><span><small>{t("Temps restant")}</small><strong>{Math.floor(remaining / 3_600_000)} h</strong></span></span>
            </span>
            <div className="hz-timer-copy">
              <strong className="hz-remaining">{formatDuration(remaining)}</strong>
              <p>{t("Expiration :")} <b>{dayTime(hold.expires_at, locale)}</b><br />{t("Décision avant :")} <b>{dayTime(decideBy, locale)}</b></p>
            </div>
          </div>
          <div className="hz-metrics">
            <div><strong>{t("3 h finales")}</strong>{t("Décidez ou libérez votre option avant la zone finale.")}</div>
            <div><strong>48 h</strong>{t("Suspension des nouvelles options si elle expire sans action.")}</div>
          </div>
          <div className="hz-bar" role="progressbar" aria-label={t("Temps écoulé")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(elapsed)}><span style={{ width: `${elapsed}%` }} /></div>
          <div className="hz-legend"><span>{t("Activation")}</span><span>H−3</span><span>{t("Expiration")}</span></div>
        </section>

        {hold.competing ? (
          <p className="hz-warn"><Info size={18} aria-hidden="true" /><span><strong>{t("Une autre confirmation est déjà en cours")}</strong>{t("Votre option reste active. Si la première procédure n’aboutit pas, vous restez dans la course sans devoir tout recommencer.")}</span></p>
        ) : (
          <p className="hz-warn blue"><Info size={18} aria-hidden="true" /><span>{t("Le premier étudiant qui finalise la procédure de location reçoit la priorité.")}</span></p>
        )}

        {error && <p role="alert" className="hz-error">{error}</p>}

        <div className="hz-option-actions">
          <button type="button" className="hz-action" onClick={() => setSheet("confirm")}>{t("Choisir la suite")}<ArrowRight size={17} aria-hidden="true" /></button>
          {final ? (
            <p className="hz-warn red"><AlertTriangle size={18} aria-hidden="true" /><span><strong>{t("Moins de 3 h avant l’échéance")}</strong>{t("La libération n’est plus disponible. Confirmer sans avoir effectué de visite suspend vos nouvelles options pendant 7 jours.")}</span></p>
          ) : (
            <button type="button" className="hz-action danger" onClick={() => setSheet("release")}>{t("Libérer l’option")}</button>
          )}
        </div>
        <p className="hz-footnote">{t("Votre option est enregistrée dans Mon logement.")}</p>
      </div>

      {sheet === "confirm" && (
        <Dialog title={t("Confirmer ce logement")} variant="sheet" onClose={() => setSheet(null)}>
          <button type="button" className="sheet-close" onClick={() => setSheet(null)} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text left">{t("Vous êtes sur le point d’avancer vers la suite du parcours pour ce logement. Votre option reste active pendant votre choix.")}</p>
          <button type="button" className="hz-action" onClick={() => router.push(`/options/${hold.id}/confirmer`)}>{t("Oui, continuer")}</button>
          <button type="button" className="hz-action outline" onClick={() => setSheet(null)}>{t("Annuler")}</button>
        </Dialog>
      )}
      {sheet === "release" && (
        <Dialog title={t("Libérer cette option ?")} variant="sheet" onClose={() => { if (!releasing) setSheet(null); }}>
          <button type="button" className="sheet-close" onClick={() => setSheet(null)} disabled={releasing} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text left"><strong>{hold.listing.title}</strong></p>
          <p className="dialog-text left">{t("L’option ne sera plus active. Vous pourrez retrouver son enregistrement dans votre historique. Une libération volontaire ne déclenche aucune pénalité.")}</p>
          <button type="button" className="hz-action danger" onClick={release} disabled={releasing}>
            {releasing && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}{t("Libérer l’option")}
          </button>
          <button type="button" className="hz-action outline" onClick={() => setSheet(null)} disabled={releasing}>{t("Revenir")}</button>
        </Dialog>
      )}
    </>
  );
}

// Option history: activation and closing dates.
function Journey({ hold, closedLabel }: { hold: HoldDetail; closedLabel: string }) {
  const t = useT();
  const locale = useIntlLocale();
  const closed = hold.closed_at ?? hold.expires_at;
  return (
    <section className="hz-card" aria-labelledby="hz-journey-title">
      <h3 id="hz-journey-title">{t("Votre parcours")}</h3>
      <ol className="hz-steps-list">
        <li className="done"><span aria-hidden="true"><CalendarDays size={14} /></span><span><strong>{t("Option activée")}</strong><small>{dayTime(hold.created_at, locale)}</small></span></li>
        <li className="done"><span aria-hidden="true"><History size={14} /></span><span><strong>{t(closedLabel)}</strong><small>{dayTime(closed, locale)}</small></span></li>
      </ol>
    </section>
  );
}

// Expired option: 48 h suspension of new options.
function ExpiredPanel({ hold, offset }: { hold: HoldDetail; offset: number }) {
  const t = useT();
  const locale = useIntlLocale();
  const remaining = useRemaining(hold.suspended_until, offset, 30_000);
  const done = !hold.suspended_until || remaining <= 0;
  const progress = done ? 100 : Math.min(100, Math.max(0, 100 - (remaining / SUSPENSION_MS) * 100));
  return (
    <section className="hz-archive expired">
      <span className="hz-emblem" aria-hidden="true"><Clock3 size={26} /></span>
      <h1>{t("Option expirée")}</h1>
      <p>{t("Les 24 h sont écoulées. Votre option n’est plus active.")}</p>
      <div className={`hz-cooldown${done ? " complete" : ""}`}>
        <div className="hz-cooldown-head">{done ? <Check size={15} aria-hidden="true" /> : <Clock3 size={15} aria-hidden="true" />}<span>{t(done ? "Suspension terminée" : "Nouvelles options suspendues")}</span><span>48 h</span></div>
        <strong className="hz-cooldown-time">{done ? t("48 h écoulées") : t("{time} restantes", { time: formatDuration(remaining) })}</strong>
        <div className="hz-bar" role="progressbar" aria-label={t("Temps de suspension écoulé")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{ width: `${progress}%` }} /></div>
        <div className="hz-legend"><span>{t("Expiration")}</span><span>24 h</span><span>{t("Fin des 48 h")}</span></div>
        {hold.suspended_until && <p>{t(done ? "Fin de cette suspension :" : "Réactivation prévue :")} <strong>{dayTime(hold.suspended_until, locale)}</strong></p>}
      </div>
    </section>
  );
}

function ExpiredHold({ hold, offset }: { hold: HoldDetail; offset: number }) {
  const t = useT();
  return (
    <>
      <ListingCard hold={hold} />
      <div className="hz-body">
        <ExpiredPanel hold={hold} offset={offset} />
        <p className="hz-warn blue"><Info size={18} aria-hidden="true" /><span>{t("Vous pouvez toujours explorer les logements et demander des visites. Seule l’activation d’options 24 h est suspendue.")}</span></p>
        <Journey hold={hold} closedLabel="Option expirée" />
        <Link href="/explore" className="hz-action">{t("Continuer à explorer")}</Link>
      </div>
    </>
  );
}

// Another student rented the listing; closed with no penalty.
function RentedPanel() {
  const t = useT();
  return (
    <section className="hz-archive">
      <span className="hz-emblem" aria-hidden="true"><MapPinned size={26} /></span>
      <h1>{t("Ce logement a déjà été loué.")}</h1>
      <p>{t("Un autre étudiant a finalisé la location. Votre option est maintenant fermée, sans pénalité pour vous.")}</p>
    </section>
  );
}

function RentedHold({ hold }: { hold: HoldDetail }) {
  const t = useT();
  return (
    <>
      <ListingCard hold={hold} />
      <div className="hz-body">
        <RentedPanel />
        <p className="hz-warn blue"><Search size={18} aria-hidden="true" /><span><strong>{t("D’autres logements vous attendent")}</strong>{t("Retrouvez des logements similaires près de votre campus.")}</span></p>
        <Link href="/search" className="hz-action">{t("Voir des logements similaires")}</Link>
      </div>
    </>
  );
}

// Released voluntarily, or converted (Instant Booking / booking after a visit).
function ClosedPanel({ hold }: { hold: HoldDetail }) {
  const t = useT();
  const converted = hold.status === "converted";
  return (
    <section className="hz-archive">
      <span className="hz-emblem" aria-hidden="true">{converted ? <Check size={26} /> : <History size={26} />}</span>
      <h1>{t(converted ? "Option confirmée" : "Option libérée")}</h1>
      <p>{converted
        ? t("Vous avez poursuivi votre parcours pour ce logement.") + (hold.case?.payment_reference ? ` ${t("Paiement {ref} en vérification.", { ref: hold.case.payment_reference })}` : "")
        : t("Vous avez choisi de ne pas poursuivre cette option. Aucune pénalité n’a été appliquée.")}</p>
    </section>
  );
}

function ClosedHold({ hold }: { hold: HoldDetail }) {
  const t = useT();
  const converted = hold.status === "converted";
  return (
    <>
      <ListingCard hold={hold} />
      <div className="hz-body">
        <ClosedPanel hold={hold} />
        <Journey hold={hold} closedLabel={converted ? "Option confirmée" : "Option libérée"} />
        <Link href={converted ? "/mon-logement" : `/logements/${hold.listing.slug}`} className="hz-action">
          {t(converted ? "Ouvrir Mon logement" : "Revoir le logement")}
        </Link>
      </div>
    </>
  );
}

// « Historique » of Options 24 h: the detail of a closed option in a bottom sheet, without leaving the list.
export function HoldHistorySheet({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const { state, refresh } = useHold(id);
  let content: ReactNode;
  if (state.status === "loading") {
    content = <p className="hz-sheet-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />{t("Chargement de votre option…")}</p>;
  } else if (state.status !== "ready") {
    content = <HoldStatusGate state={state} onRetry={refresh} />;
  } else {
    const { hold, offset } = state;
    const expired = hold.status === "expired";
    const rented = !expired && hold.closed_reason === "listing_rented";
    content = (
      <>
        {expired ? <ExpiredPanel hold={hold} offset={offset} /> : rented ? <RentedPanel /> : <ClosedPanel hold={hold} />}
        <ListingCard hold={hold} />
        {hold.status !== "active" && (
          <Journey hold={hold} closedLabel={expired ? "Option expirée" : hold.status === "converted" ? "Option confirmée" : rented ? "Option fermée" : "Option libérée"} />
        )}
        <button type="button" className="hz-action" onClick={onClose}>{t("Retour à l’historique")}</button>
      </>
    );
  }
  return <HzSheet title="Détail de l’option" onClose={onClose}>{content}</HzSheet>;
}

function Screen({ id }: { id: string }) {
  const { state, refresh } = useHold(id);
  if (state.status !== "ready") return <HoldStatusGate state={state} onRetry={refresh} />;
  const { hold, offset } = state;
  if (hold.status === "active") return <ActiveHold hold={hold} offset={offset} onChanged={refresh} />;
  if (hold.status === "expired") return <ExpiredHold hold={hold} offset={offset} />;
  if (hold.closed_reason === "listing_rented") return <RentedHold hold={hold} />;
  return <ClosedHold hold={hold} />;
}

export function HoldView({ id }: { id: string }) {
  return (
    <>
      <HzHeader title="Mon option" back="/mon-logement/options" crumb="Options 24 h" />
      <Screen id={id} />
    </>
  );
}
