"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarPlus, Check, Clock3, MapPin } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { visitTime, type MyVisit } from "../application/my-housing";
import { daysUntil, longDay, money } from "../application/visit-format";
import { downloadCalendar, mapsLink } from "./VisitAppointment";
import { HzPhoto } from "./HousingParts";
import { VisitActions } from "./VisitActions";

const CHECKLIST = [
  "Vérifier le trajet et le temps de déplacement",
  "Préparer vos questions sur le loyer et les charges",
  "Vérifier les équipements et les règles de la maison",
];

// Countdown between the confirmation and the appointment.
function Countdown({ visit, at }: { visit: MyVisit; at: number }) {
  const t = useT();
  const [now] = useState(() => Date.now());
  const days = daysUntil(at, now);
  const start = visit.confirmed_at ? Date.parse(visit.confirmed_at) : Date.parse(visit.created_at);
  const elapsed = at > start ? Math.min(100, Math.max(0, ((now - start) / (at - start)) * 100)) : 100;
  const title = days === 0 ? t("C’est aujourd’hui") : days === 1 ? t("Demain") : t("Encore {n} jours", { n: days });
  const place = [visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", ");

  return (
    <section className="hz-countdown" aria-label={t("Temps restant avant la visite")}>
      <div className="hz-countdown-top">
        <span className="hz-countdown-clock" aria-hidden="true"><Clock3 size={18} /></span>
        <span className="hz-countdown-meta">{t("Le compte à rebours")}</span>
        <span className="hz-countdown-badge">{t("J−{n}", { n: days })}</span>
      </div>
      <p className="hz-countdown-main"><strong>{title}</strong><span>{t("avant votre visite confirmée")}</span></p>
      <div className="hz-progress" role="progressbar" aria-label={t("Temps écoulé depuis la confirmation")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(elapsed)}>
        <span style={{ width: `${elapsed}%` }} />
      </div>
      <a className="hz-map-button" href={mapsLink(visit)} target="_blank" rel="noopener noreferrer" aria-label={t("Voir la zone du logement sur Google Maps")}>
        <span className="hz-map-icon" aria-hidden="true"><MapPin size={18} /></span>
        <span className="hz-map-copy"><strong>{t("Voir sur la carte")}</strong><small>{place ? `${place} · ` : ""}{t("Localisation du secteur")}</small></span>
        <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </section>
  );
}

// Confirmed appointment (approved design): date, countdown, map, checklist, calendar and changes.
export function ConfirmedVisitView({ visit, onChanged }: { visit: MyVisit; onChanged: () => Promise<void> | void }) {
  const t = useT();
  const locale = useIntlLocale();
  const [checked, setChecked] = useState<boolean[]>(() => CHECKLIST.map(() => false));
  const at = visitTime(visit);
  const done = checked.filter(Boolean).length;

  return (
    <div className="hz-confirmed">
      <header className="hz-confirmed-top">
        <Link className="hz-round" href="/mon-logement/visites" aria-label={t("Retour")}><ArrowLeft size={19} aria-hidden="true" /></Link>
        <p>{t("Visite confirmée")}<small>{t("Étape {n} sur {total}", { n: 4, total: 4 })}</small></p>
        <span aria-hidden="true" />
      </header>
      <div className="hz-body">
        <section className="hz-confirm-hero">
          <span className="hz-confirm-icon" aria-hidden="true"><Check size={40} strokeWidth={2.6} /></span>
          <span className="hz-confirm-kicker">{t("Visite confirmée par le propriétaire")}</span>
          <h1>{t("Votre visite est bien planifiée.")}</h1>
          <p>{t("Votre créneau est confirmé. Retrouvez les informations essentielles et préparez votre visite sereinement.")}</p>
        </section>

        <section className="hz-confirm-property">
          <HzPhoto photo={visit.listing.photo} className="hz-confirm-photo" />
          <div>
            <h2>{visit.listing.title}</h2>
            {visit.listing.price_tnd ? <p>{money(visit.listing.price_tnd, locale)} {t("/ mois")}</p> : null}
          </div>
        </section>

        {at && (
          <section className="hz-appointment-card" aria-labelledby="hz-rdv-label">
            <span className="hz-appointment-label" id="hz-rdv-label">{t("Votre rendez-vous")}</span>
            <strong className="hz-appointment-date">{longDay(at, locale)}</strong>
            <span className="hz-appointment-time">{visit.slot_start} – {visit.slot_end}</span>
            <span className="hz-appointment-meta"><span>✓ {t("Confirmé")}</span><span>{t("Heure locale de Tunis")}</span><span>{t("Réf. {ref}", { ref: visit.reference })}</span></span>
          </section>
        )}

        {at && <Countdown visit={visit} at={at} />}

        <p className="hz-status-strip"><span aria-hidden="true">●</span>{t("Le propriétaire a confirmé ce créneau.")}</p>

        <section className="hz-prepare" aria-labelledby="hz-prepare-title">
          <h3 id="hz-prepare-title">{t("Préparez votre visite")}</h3>
          <p>{t("Une courte checklist pour arriver avec les bonnes questions.")}</p>
          <div className="hz-check-list">
            {CHECKLIST.map((item, index) => (
              <label key={item} className={`hz-check-row${checked[index] ? " done" : ""}`}>
                <input type="checkbox" checked={checked[index]} onChange={(event) => setChecked((list) => list.map((value, at) => (at === index ? event.target.checked : value)))} />
                <span>{t(item)}</span>
              </label>
            ))}
          </div>
          <p className="hz-check-progress" aria-live="polite">{t("{n}/3 éléments préparés", { n: done })}</p>
        </section>

        <section className="hz-next-card">
          <strong>{t("Après la visite")}</strong>
          <p>{t("Vous pourrez retrouver le logement dans Mon logement et indiquer à AlmaDwell si vous souhaitez poursuivre.")}</p>
        </section>

        <div className="hz-confirmed-actions">
          <button type="button" className="hz-action" onClick={() => downloadCalendar(visit)}><CalendarPlus size={17} aria-hidden="true" />{t("Ajouter à mon agenda")}</button>
          <VisitActions visit={visit} onChanged={onChanged} />
        </div>
      </div>
    </div>
  );
}
