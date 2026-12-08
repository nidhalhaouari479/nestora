"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { PHASES, type Journey, type MoveDossier } from "../domain/journey";
import { dossierQuery, useMoveIn, useSelectedDossier } from "../application/use-move-in";
import { DocumentsSheet } from "./DocumentsSheet";
import { MoveGate, MoveHead, MoveIcon, formatDay, locationLabel, photoStyle } from "./parts";

const phaseHref = (dossier: MoveDossier, phase: number) => `/mon-logement/emmenagement/etape/${phase}${dossierQuery(dossier.case_id)}`;

// Status line of the current phase (arrival proposal and rejected payments refine it).
export function currentStatus(journey: Journey) {
  const moveIn = journey.moveIn;
  if (journey.initialRejected) return "Paiement non validé";
  if (journey.state === "arrivalwait" && moveIn?.arrival_proposed_at && moveIn.appointment_date) {
    if (moveIn.arrival_decision === "accepted") return "Accord transmis · validation attendue";
    if (moveIn.arrival_decision === "rejected") return "Date refusée · nouvelle proposition attendue";
    return "Date proposée · votre décision attendue";
  }
  if (journey.state === "keys" && journey.keysDeclared) return "Réception déclarée · validation attendue";
  return journey.copy.status;
}

function currentCopy(journey: Journey) {
  if (journey.initialRejected) return { title: "Votre paiement n’a pas pu être vérifié.", copy: "Contactez AlmaDwell pour régulariser votre réservation." };
  return { title: journey.copy.title, copy: journey.copy.copy };
}

function Row({ phase, status, href }: { phase: number; status?: string; href?: string }) {
  const t = useT();
  const item = PHASES[phase - 1];
  const content = (
    <>
      <span className="mv-row-icon"><MoveIcon name={item.icon} /></span>
      <span className="mv-row-text"><strong>{String(phase).padStart(2, "0")}. {t(item.title)}</strong>{status && <small>{t(status)}</small>}</span>
      {href && <MoveIcon name="chev" className="mv-row-chev" />}
    </>
  );
  return href ? <Link className="mv-row" href={href}>{content}</Link> : <div className="mv-row">{content}</div>;
}

function Timeline({ dossier, journey }: { dossier: MoveDossier; journey: Journey }) {
  const t = useT();
  const locale = useIntlLocale();
  const tone = journey.initialRejected ? "correction" : journey.copy.tone;
  const text = currentCopy(journey);
  const ctaHref = journey.state === "balance" ? `/mon-logement/emmenagement/solde${dossierQuery(dossier.case_id)}` : phaseHref(dossier, journey.phase);
  return (
    <ol className="mv-timeline">
      {PHASES.map((item, index) => {
        const n = index + 1;
        const done = n <= journey.completed;
        const current = !journey.finished && n === journey.phase;
        if (!current) {
          return (
            <li key={item.title} className={`mv-item ${done ? "done" : "upcoming"}`}>
              <span className="mv-node" aria-hidden="true">{done && <MoveIcon name="check" />}</span>
              <Row phase={n} status={done ? item.done : "À venir"} href={phaseHref(dossier, n)} />
            </li>
          );
        }
        const variant = journey.state === "balance" ? "balance-due" : tone === "action" ? "action-needed" : tone === "correction" ? "correction" : "";
        return (
          <li key={item.title} className={`mv-item current ${variant}`}>
            <span className="mv-node" aria-hidden="true"><MoveIcon name={tone === "action" ? "arrow" : tone === "correction" ? "info" : "clock"} /></span>
            <section className="mv-current" aria-current="step">
              <Row phase={n} href={tone === "wait" ? phaseHref(dossier, n) : undefined} />
              <span className="mv-status"><MoveIcon name={tone === "action" && journey.state !== "balance" ? "check" : "clock"} />{t(currentStatus(journey))}</span>
              <h3>{t(text.title)}</h3>
              {journey.copy.date && journey.arrivalDate && <div className="mv-date"><MoveIcon name="calendar" />{formatDay(journey.arrivalDate, locale)}</div>}
              <p>{t(text.copy)}</p>
              {journey.phase === 3 && (
                <div className="mv-balance-mini">
                  <span className={journey.state === "balance" ? "active" : "complete"}>{t("1 · Paiement")}</span>
                  <span className={journey.state === "balancewait" ? "active" : ""}>{t("2 · Vérification")}</span>
                </div>
              )}
              <div className="mv-owner"><MoveIcon name={tone === "action" ? "user" : "shield"} />{t(journey.copy.owner)}</div>
              {tone !== "wait" && <Link className="mv-cta" href={ctaHref}>{t(journey.copy.cta)}<MoveIcon name="arrow" /></Link>}
            </section>
          </li>
        );
      })}
    </ol>
  );
}

function JourneyView({ dossiers, dossier, journey }: { dossiers: MoveDossier[]; dossier: MoveDossier; journey: Journey }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const [docs, setDocs] = useState(false);
  const badge = journey.finished ? ["check", "Dossier finalisé"] : journey.phase === 1 ? ["layers", "Demande en vérification"] : ["layers", "Dossier actif"];
  const location = locationLabel(dossier);
  return (
    <>
      <section className="mv-hero" style={photoStyle(dossier)}>
        <div className="mv-hero-copy">
          <span className="mv-hero-badge"><MoveIcon name={badge[0]} />{t(badge[1])}</span>
          <h2>{dossier.listing?.title ?? t("Mon dossier de location")}</h2>
          <span className="mv-location"><MoveIcon name="pin" />{location || dossier.case_reference}</span>
        </div>
      </section>
      {dossiers.length > 1 && (
        <select className="mv-switch" aria-label={t("Choisir un dossier")} value={dossier.case_id}
          onChange={(event) => router.replace(`?dossier=${encodeURIComponent(event.target.value)}`, { scroll: false })}>
          {dossiers.map((item) => <option key={item.case_id} value={item.case_id}>{item.listing?.title ?? item.case_reference}</option>)}
        </select>
      )}
      <div className="mv-section">
        <h2>{t("Votre parcours")}</h2>
        <span className="mv-stagecount">{journey.finished ? t("6 étapes validées") : t("Étape {n} sur 6", { n: journey.phase })}</span>
      </div>
      <div className="mv-meter" role="img" aria-label={t("{n} étapes validées sur 6", { n: journey.completed })}>
        {PHASES.map((item, index) => <span key={item.title} className={index < journey.completed ? "done" : index === journey.completed && !journey.finished ? "current" : ""} />)}
      </div>
      <Timeline dossier={dossier} journey={journey} />
      {journey.finished ? (
        <>
          <section className="mv-done-panel">
            <div className="mv-emblem"><MoveIcon name="homecheck" /></div>
            <h2>{t("Bienvenue chez vous !")}</h2>
            <p>{journey.arrivalDate
              ? t("Votre emménagement est terminé le {date}. Votre dossier reste disponible.", { date: formatDay(journey.arrivalDate, locale) })
              : t("Votre emménagement est terminé. Votre dossier reste accessible dans vos documents.")}</p>
          </section>
          <button type="button" className="mv-action" onClick={() => setDocs(true)}>{t("Consulter mes documents")}<MoveIcon name="arrow" /></button>
          <Link className="mv-action dark" href="/mon-logement/loyer"><MoveIcon name="wallet" />{t("Suivi de loyer")}<MoveIcon name="arrow" /></Link>
        </>
      ) : (
        <div className="mv-docs">
          <button type="button" className="mv-row" onClick={() => setDocs(true)}>
            <span className="mv-row-icon"><MoveIcon name="file" /></span>
            <span className="mv-row-text"><strong>{t("Mes documents")}</strong><small>{t("Les documents de votre dossier")}</small></span>
            <MoveIcon name="chev" className="mv-row-chev" />
          </button>
        </div>
      )}
      {docs && <DocumentsSheet dossier={dossier} journey={journey} onClose={() => setDocs(false)} />}
    </>
  );
}

// "Emménagement" (and "Mon dossier"): the 6-phase journey of the selected rental case.
export function MoveOverview({ wanted, back = "/mon-logement", backLabel = "Mon logement" }: { wanted?: string | null; back?: string; backLabel?: string }) {
  const t = useT();
  const { state, retry } = useMoveIn();
  const dossiers = state.status === "ready" ? state.data.dossiers : [];
  const selected = useSelectedDossier(dossiers, wanted);
  return (
    <div className="mv-page">
      <MoveHead back={back} backLabel={backLabel} title="Emménagement" />
      <MoveGate state={state} retry={retry}>
        {(data) => selected ? (
          <>
            <JourneyView dossiers={data.dossiers} dossier={selected.dossier} journey={selected.journey} />
            {!data.available && <p className="mv-soon"><MoveIcon name="info" />{t("Le suivi détaillé de votre emménagement sera bientôt disponible.")}</p>}
          </>
        ) : (
          <div className="mv-empty">
            <div className="mv-emblem"><MoveIcon name="home" /></div>
            <h2>{t("Votre parcours commence ici")}</h2>
            <p>{t("Vous n’avez pas de dossier d’emménagement en cours. Vous retrouverez ici le suivi de votre réservation lorsqu’un dossier sera disponible.")}</p>
            <Link href="/mon-logement/visites" className="mv-action">{t("Voir mes visites")}<MoveIcon name="arrow" /></Link>
          </div>
        )}
      </MoveGate>
    </div>
  );
}
