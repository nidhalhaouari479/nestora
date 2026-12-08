"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { confirmKeys } from "../application/move-in";
import { daysBetween, tunisToday, type Journey, type MoveDossier } from "../domain/journey";
import { dossierQuery } from "../application/use-move-in";
import { MoveIcon, formatDay } from "./parts";

const CHECKS = [
  "État général du logement vérifié",
  "Mobilier et équipements vérifiés",
  "Observations vérifiées ou absence de problème constatée",
  "Clés et accès vérifiés",
];

// Today's date in Tunis, refreshed every 30 s so the page flips by itself at midnight.
function useClock() {
  const [clock, setClock] = useState(() => ({ today: tunisToday(), now: Date.now() }));
  useEffect(() => {
    const id = window.setInterval(() => setClock({ today: tunisToday(), now: Date.now() }), 30000);
    return () => window.clearInterval(id);
  }, []);
  return clock;
}

// Step 5: countdown until the confirmed arrival date, then inspection + keys receipt on the day.
export function KeysHandover({ dossier, journey, done, refresh }: { dossier: MoveDossier; journey: Journey; done: boolean; refresh: () => Promise<void> }) {
  const t = useT();
  const locale = useIntlLocale();
  const { today, now } = useClock();
  const moveIn = journey.moveIn;
  const date = journey.arrivalDate;
  const declared = journey.keysDeclared;
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false));
  const [received, setReceived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = dossierQuery(dossier.case_id);

  if (done) {
    return (
      <div className="mv-keys">
        <section className="mv-keys-hero">
          <div className="mv-keys-mark"><MoveIcon name="key" /></div>
          <span className="mv-keys-eyebrow">{t("Étape 5 terminée")}</span>
          <h2 className="mv-keys-heading">{t("Remise des clés validée")}</h2>
          <p className="mv-keys-lede">{t("La réception de vos clés est enregistrée et validée dans votre dossier.")}</p>
        </section>
        <div className="mv-keys-readonly">
          <strong>✓ {t("Étape terminée")}</strong>
          {t("Vous pouvez maintenant consulter votre dossier finalisé et les documents d’emménagement.")}
        </div>
        <Link className="mv-keys-confirm" href={`/mon-logement/emmenagement/etape/6${query}`}>{t("Voir l’emménagement terminé")}</Link>
      </div>
    );
  }

  const ready = Boolean(date && today >= date);
  const days = date ? Math.max(0, daysBetween(today, date)) : 0;
  const approved = moveIn?.confirmed_at ? Date.parse(moveIn.confirmed_at) : now;
  const total = date ? Math.max(1, Date.parse(`${date}T00:00:00Z`) - approved) : 1;
  const progress = Math.min(99, Math.max(0, ((now - approved) / total) * 100));
  const hasReport = Boolean(moveIn && (moveIn.condition_items.length || moveIn.equipment_items.length));
  const canConfirm = !declared && ready && checks.every(Boolean) && received;

  async function confirm() {
    if (!dossier.lease || !canConfirm || busy) return;
    setBusy(true);
    setError(null);
    try {
      await confirmKeys(dossier.lease.id);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Une erreur est survenue. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mv-keys">
      <section className="mv-keys-hero">
        <div className="mv-keys-mark"><MoveIcon name="key" /></div>
        <span className="mv-keys-eyebrow">{t("Étape 5 sur 6 · Remise des clés")}</span>
        <h2 className="mv-keys-heading">{t(declared ? "Réception déclarée." : ready ? "C’est le jour de votre arrivée." : "Bientôt chez vous.")}</h2>
        <p className="mv-keys-lede">{t(declared
          ? "La réception est enregistrée. Nous attendons sa validation par AlmaDwell."
          : ready ? "Vérifiez l’état du logement et l’inventaire, puis confirmez la remise uniquement après réception des clés."
            : "Votre arrivée est confirmée. La remise des clés aura lieu à votre rendez-vous.")}</p>
      </section>

      <section className="mv-keys-confirmed">
        <div>
          <small>{t("Date d’arrivée confirmée")}</small>
          <strong>{date ? formatDay(date, locale) : t("Date à confirmer")}{moveIn?.appointment_time ? ` · ${moveIn.appointment_time}` : ""}</strong>
          {moveIn?.place && (
            <span className="mv-keys-place"><MoveIcon name="pin" />
              {dossier.lease?.maps_url ? <a href={dossier.lease.maps_url} target="_blank" rel="noreferrer">{moveIn.place}</a> : moveIn.place}
            </span>
          )}
        </div>
        <span className="mv-keys-chip">✓ {t("Confirmée")}</span>
      </section>

      {!ready ? (
        <div>
          <section className="mv-keys-countdown" aria-label={t("Temps restant avant votre arrivée")}>
            <div className="mv-keys-countdown-eyebrow"><MoveIcon name="clock" />{t("Jusqu’à votre arrivée")}</div>
            <div className="mv-keys-days">{days.toLocaleString(locale)}</div>
            <div className="mv-keys-unit">{days === 1 ? t("jour restant") : t("jours restants")}</div>
            <h3>{t("Nous avons hâte de vous accueillir.")}</h3>
            <p>{t("Votre rendez-vous est confirmé. Préparez sereinement votre arrivée : les étapes de remise des clés s’afficheront le jour prévu.")}</p>
            <div className="mv-keys-track"><span style={{ width: `${progress}%` }} /></div>
            <div className="mv-keys-footer"><span>{t("Rendez-vous confirmé")}</span><span>{days === 1 ? t("Demain") : t("Dans {n} jours", { n: days })}</span></div>
          </section>
          <p className="mv-keys-hint"><MoveIcon name="info" />{t("Le jour de votre arrivée, l’état des lieux et la confirmation de remise seront disponibles ici.")}</p>
        </div>
      ) : (
        <>
          <section className="mv-keys-section">
            <span className="mv-keys-kicker">{t("Le jour de votre arrivée")}</span>
            <h3>{t("État des lieux et inventaire")}</h3>
            <p>{t("Vérifiez les éléments avec la personne responsable lors de la remise des clés, avant de confirmer leur réception.")}</p>
            <div className="mv-keys-checklist">
              {CHECKS.map((label, index) => (
                <label key={label} className="mv-keys-check">
                  <input type="checkbox" checked={declared || checks[index]} disabled={declared}
                    onChange={(event) => setChecks((current) => current.map((value, i) => (i === index ? event.target.checked : value)))} />
                  <span>{t(label)}</span>
                </label>
              ))}
            </div>
            {hasReport
              ? <Link className="mv-keys-report" href={`/mon-logement/emmenagement/etat-des-lieux${query}`}>{t("Consulter l’état des lieux et l’inventaire")} →</Link>
              : <button type="button" className="mv-keys-report" disabled>{t("Document d’état des lieux à venir")}</button>}
          </section>
          <section className="mv-keys-section mv-keys-confirm-card">
            <span className="mv-keys-kicker">{t("Dernière confirmation")}</span>
            <h3>{t("Confirmation de la remise des clés")}</h3>
            <p>{t("Cette déclaration doit être faite uniquement après avoir reçu les clés en personne.")}</p>
            <label className="mv-keys-receipt">
              <input type="checkbox" checked={declared || received} disabled={declared} onChange={(event) => setReceived(event.target.checked)} />
              <span>{t("Je confirme avoir effectivement reçu les clés du logement.")}</span>
            </label>
            {error && <p className="mv-error" role="alert">{error}</p>}
            <button type="button" className="mv-keys-confirm" disabled={!canConfirm || busy} onClick={() => void confirm()}>
              {busy && <Loader2 className="spin-icon" size={16} aria-hidden="true" />}
              {declared ? t("Réception déclarée · validation attendue") : t("Confirmer la réception des clés")}
            </button>
            {declared && <div className="mv-keys-declared" role="status">✓ {t("Réception déclarée. Validation définitive en attente d’AlmaDwell.")}</div>}
          </section>
        </>
      )}
    </div>
  );
}
