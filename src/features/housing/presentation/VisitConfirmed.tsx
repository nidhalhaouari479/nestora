"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarClock, CalendarPlus, Check, Clock3, House, MapPin } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { visitTime, type MyVisit } from "../application/my-housing";
import { longDay, money, shortDay } from "../application/visit-format";
import { downloadCalendar, mapsLink } from "./VisitAppointment";
import { HzPhoto } from "./HousingParts";
import { VisitActions } from "./VisitActions";

const CHECKLIST = [
  "Vérifier le trajet et le temps de déplacement",
  "Préparer vos questions sur le loyer et les charges",
  "Vérifier les équipements et les règles de la maison",
];

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

type Marker = { key: string; label: string; n: number; when: number; ratio: number };

// Milestones drawn on the track, as a share of the confirmation → visit span: J−n days for a
// visit several days away, H−n hours when it is less than a day away. Those too close to the
// two ends are left out so they never touch the big start / end circles.
function routeMarkers(start: number, at: number): Marker[] {
  const total = at - start;
  if (total <= 0) return [];
  const useDays = total > DAY_MS;
  const unit = useDays ? DAY_MS : HOUR_MS;
  let steps = useDays
    ? Array.from({ length: Math.ceil(total / DAY_MS) - 1 }, (_, index) => Math.ceil(total / DAY_MS) - 1 - index)
    : [18, 12, 6, 3, 1];
  steps = steps.filter((n) => {
    const ratio = (at - n * unit - start) / total;
    return ratio > 0.2 && ratio < 0.8;
  });
  if (steps.length > 4) {
    const picked = [0, Math.round((steps.length - 1) / 3), Math.round((2 * (steps.length - 1)) / 3), steps.length - 1];
    steps = [...new Set(picked.map((index) => steps[index]))];
  }
  return steps.map((n) => ({ key: `${useDays ? "d" : "h"}${n}`, label: useDays ? "J−{n}" : "H−{n}", n, when: at - n * unit, ratio: (at - n * unit - start) / total }));
}

// Student walking towards the home (green sweater, yellow backpack), drawn facing right.
function Runner({ id }: { id: string }) {
  return (
    <svg className="hz-runner-svg" viewBox="0 0 60 92" focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2f8a63" /><stop offset="1" stopColor="#1d6347" /></linearGradient>
      </defs>
      <ellipse cx="31" cy="88" rx="16" ry="3" fill="#8a7046" opacity=".18" />
      <g className="limb-back-leg">
        <path d="M29 52 L25 69 L21 82" stroke="#1d3d66" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M14 84 h11" stroke="#f4f1ea" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="limb-back-arm"><path d="M26 31 L22 45 L24 50" stroke="#1d6347" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" fill="none" /></g>
      <rect x="13" y="27" width="13" height="22" rx="5" fill="#eaa93a" stroke="#b77b1d" strokeWidth="1.3" />
      <path d="M16 33 h7" stroke="#f6cd7d" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M23 27 q7-5 15 0 l2 23 q-10 5-19 0z" fill={`url(#${id})`} />
      <path d="M25 27 l3 9" stroke="#b77b1d" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M28 19 v8 h6 v-8" fill="#eab18b" />
      <circle cx="32" cy="14" r="8.5" fill="#f2c29c" />
      <path d="M23.5 13.5 q-.5-10.5 9.5-10.5 q8.5 .3 8.3 8 q-3.5-2.2-7-1.6 q-1.6 3.2-6.4 3.6 q-2.6 .2-4.4 .5z" fill="#1b2a3a" />
      <circle cx="36.3" cy="14.6" r=".95" fill="#2d2019" />
      <path d="M35 19 q1.6 1 3 0" stroke="#b56f52" strokeWidth=".9" strokeLinecap="round" fill="none" />
      <g className="limb-front-leg">
        <path d="M32 52 L37 68 L43 80" stroke="#24497a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M40 83 h12" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="limb-front-arm">
        <path d="M36 31 L41 44 L38 50" stroke="#2f8a63" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="38" cy="51" r="2.6" fill="#f2c29c" />
      </g>
    </svg>
  );
}

// Pale buildings on the left of the scene (where the student starts).
function SceneCity() {
  return (
    <svg className="hz-route-city" viewBox="0 0 150 76" focusable="false" aria-hidden="true">
      <path d="M96 13 q3-6 9-4 q3-5 9-1 q6 0 5 5z" fill="#e3eef4" />
      <rect x="4" y="34" width="26" height="40" rx="1.5" fill="#e6edef" />
      <rect x="26" y="20" width="30" height="54" rx="1.5" fill="#dbe7ec" />
      <rect x="58" y="10" width="32" height="64" rx="1.5" fill="#d4e3ea" />
      <rect x="88" y="30" width="26" height="44" rx="1.5" fill="#e2ebee" />
      {[0, 1, 2, 3].map((row) => [0, 1, 2].map((col) => <rect key={`a${row}${col}`} x={31 + col * 8} y={26 + row * 11} width="5" height="6" rx="1" fill="#b9d2de" />))}
      {[0, 1, 2, 3, 4].map((row) => [0, 1, 2].map((col) => <rect key={`b${row}${col}`} x={63 + col * 9} y={16 + row * 11} width="6" height="6" rx="1" fill="#aecbd9" />))}
      {[0, 1, 2].map((row) => <rect key={`c${row}`} x="8" y={40 + row * 10} width="18" height="5" rx="1" fill="#cddde5" />)}
      <path d="M0 76 q8-15 20-8 q6-11 17-4 q9-8 17 2 q6-6 13 1 q10-10 22-1 q8-6 15 3 q9-9 20 0 q7-5 12 2 v5z" fill="#cfe3d5" />
      <path d="M118 74 v-12 M126 74 v-9" stroke="#9aa98f" strokeWidth="1.6" />
      <circle cx="118" cy="58" r="7" fill="#b9d8c4" /><circle cx="126" cy="62" r="6" fill="#c7e0cf" />
    </svg>
  );
}

// The home the student is walking to, with trees (right end of the scene).
function SceneHome() {
  return (
    <svg className="hz-route-home" viewBox="0 0 138 92" focusable="false" aria-hidden="true">
      <path d="M18 14 q3-7 10-5 q4-5 10 0 q6 0 5 5z" fill="#e3eef4" />
      <path d="M30 90 v-50 l40-15 v65z" fill="#efe5d8" />
      <path d="M70 25 l44 10 v55 h-44z" fill="#f8f2ea" />
      <path d="M26 41 l44-18 l48 11" stroke="#d8cbb9" strokeWidth="3" strokeLinejoin="round" fill="none" />
      <rect x="76" y="44" width="32" height="10" rx="1.5" fill="#9cc1d5" />
      <rect x="76" y="60" width="32" height="10" rx="1.5" fill="#9cc1d5" />
      <path d="M84 44 v10 M92 44 v10 M100 44 v10 M84 60 v10 M92 60 v10 M100 60 v10" stroke="#e9f2f6" strokeWidth="1.2" />
      <rect x="38" y="48" width="9" height="9" rx="1" fill="#b4cfdc" /><rect x="53" y="44" width="9" height="9" rx="1" fill="#b4cfdc" />
      <rect x="38" y="64" width="9" height="9" rx="1" fill="#b4cfdc" /><rect x="53" y="61" width="9" height="9" rx="1" fill="#b4cfdc" />
      <rect x="86" y="76" width="13" height="14" rx="1.5" fill="#7f9fb2" />
      <path d="M14 90 v-22 M14 76 l-5-5 M14 79 l5-6" stroke="#8a6a4d" strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="60" r="12" fill="#6fb48d" /><circle cx="8" cy="66" r="7" fill="#82c29d" />
      <path d="M126 90 v-24 M126 74 l-5-5 M126 78 l5-6" stroke="#8a6a4d" strokeWidth="2" strokeLinecap="round" />
      <circle cx="126" cy="57" r="11" fill="#5ea883" /><circle cx="132" cy="64" r="6.5" fill="#79bc95" />
      <path d="M0 92 q6-8 14-4 q6-6 13 0 q8-5 14 2 q40-3 80-1 q8-6 17 3z" fill="#a9d3b8" />
    </svg>
  );
}

// Countdown between the confirmation and the appointment, following real time.
function Countdown({ visit, at }: { visit: MyVisit; at: number }) {
  const t = useT();
  const gradient = `hz-runner-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 30_000);
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  const confirmed = visit.confirmed_at ? Date.parse(visit.confirmed_at) : Date.parse(visit.created_at);
  const start = Number.isFinite(confirmed) && confirmed < at ? confirmed : at - 3 * DAY_MS;
  const ratio = Math.max(0, Math.min(1, (now - start) / (at - start)));
  const remaining = at - now;
  const passed = remaining <= 0;
  const days = Math.max(0, Math.ceil(remaining / DAY_MS));
  const hours = Math.max(1, Math.ceil(remaining / HOUR_MS));
  const lastDay = !passed && remaining <= DAY_MS;
  const markers = useMemo(() => routeMarkers(start, at), [start, at]);
  const locale = useIntlLocale();
  const place = [visit.listing.neighborhood, visit.listing.city].filter(Boolean).join(", ");

  const copy = passed
    ? { title: t("Le rendez-vous est arrivé"), text: t("Le parcours est terminé. Retrouvez la suite dans Mon logement."), pill: t("Terminé"), remaining: t("Terminé") }
    : lastDay
      ? { title: t("Votre visite approche"), text: t("Encore {n} h environ avant le rendez-vous. Pensez à préparer votre trajet.", { n: hours }), pill: t("Dernier jour"), remaining: t("{n} h", { n: hours }) }
      : { title: t("Il reste {n} jours", { n: days }), text: t("Votre compte à rebours avance en temps réel jusqu’à la visite."), pill: t("J−{n}", { n: days }), remaining: t("{n} jours", { n: days }) };
  // Track runs between the centres of the two end circles (26 px from each side).
  const along = (value: number) => `calc(26px + (100% - 52px) * ${value})`;

  return (
    <section className={`hz-countdown${passed ? " passed" : ""}`} aria-label={t("Temps restant avant la visite")}>
      <div className="hz-countdown-top">
        <span className="hz-countdown-clock" aria-hidden="true"><Clock3 size={21} strokeWidth={1.75} /></span>
        <span className="hz-countdown-meta">{t("Le compte à rebours")}</span>
        <span className="hz-countdown-badge">{copy.pill}</span>
      </div>
      <p className="hz-countdown-main" aria-live="polite"><strong>{copy.title}</strong><span>{copy.text}</span></p>
      <div className="hz-route" aria-label={t("Progression du compte à rebours")}>
        <div className="hz-route-scene" aria-hidden="true">
          <SceneCity />
          <SceneHome />
          <span className="hz-route-ground" />
          <div className={`hz-runner${passed ? " finished" : ""}`} style={{ left: along(ratio) }}>
            <Runner id={gradient} />
          </div>
        </div>
        <div className="hz-route-stage">
          <div className="hz-route-track" role="progressbar" aria-label={t("Temps écoulé depuis la confirmation")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={passed ? 100 : Math.min(99, Math.floor(ratio * 100))}>
            <span style={{ width: `${ratio * 100}%` }} />
          </div>
          <span className="hz-route-node start" aria-hidden="true"><MapPin size={19} strokeWidth={2.2} /></span>
          <span className={`hz-route-node end${passed ? " done" : ""}`} aria-hidden="true"><House size={19} strokeWidth={2.2} /></span>
          {markers.map((marker) => (
            <span key={marker.key} className={`hz-route-marker${now >= marker.when ? " reached" : ""}`} style={{ left: along(marker.ratio) }} aria-hidden="true">
              <i /><span className="hz-route-label">{t(marker.label, { n: marker.n })}</span>
            </span>
          ))}
          <span className="hz-route-node-label start">{shortDay(start, locale)}</span>
          <span className="hz-route-node-label end">{t("Visite")}</span>
        </div>
        <div className="hz-route-info">
          <div>
            <span className="hz-route-info-icon" aria-hidden="true"><Clock3 size={18} /></span>
            <span><small>{t("Temps restant")}</small><strong>{copy.remaining}</strong></span>
          </div>
          <div>
            <span className="hz-route-info-icon" aria-hidden="true"><CalendarClock size={18} /></span>
            <span><small>{t("Rendez-vous")}</small><strong>{shortDay(at, locale)} · {visit.slot_start}</strong></span>
          </div>
        </div>
      </div>
      <a className="hz-map-button" href={mapsLink(visit)} target="_blank" rel="noopener noreferrer" aria-label={t("Voir la zone du logement sur Google Maps")}>
        <span className="hz-map-icon" aria-hidden="true"><MapPin size={20} /></span>
        <span className="hz-map-copy"><strong>{t("Voir sur la carte")}</strong><small>{place ? `${place} · ` : ""}{t("Localisation du secteur")}</small></span>
        <ArrowUpRight size={17} aria-hidden="true" />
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
          <span className="hz-confirm-icon" aria-hidden="true"><Check size={36} strokeWidth={2.4} /></span>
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
