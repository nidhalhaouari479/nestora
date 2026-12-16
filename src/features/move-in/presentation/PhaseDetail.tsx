"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { MOVE_STATES, PHASES, PHASE_UPCOMING_COPY, type Journey, type MoveDossier } from "../domain/journey";
import { dossierQuery, useMoveIn, useSelectedDossier } from "../application/use-move-in";
import { ArrivalChoice } from "./ArrivalChoice";
import { ContractSheets, type ContractSheetKind } from "./ContractSheets";
import { DocumentsSheet } from "./DocumentsSheet";
import { KeysHandover } from "./KeysHandover";
import { currentStatus } from "./MoveOverview";
import { JourneyStrip, MoveGate, MoveIcon, PhaseArt, PhaseTop, PropertySummary, formatAmount, formatDay } from "./parts";

type Mode = "done" | "current" | "future";
type Ctx = { dossier: MoveDossier; journey: Journey; phase: number; mode: Mode; query: string; refresh: () => Promise<void> };

function Hero({ ctx, title, copy, badge, tone }: { ctx: Ctx; title?: string; copy?: string; badge?: string; tone?: string }) {
  const t = useT();
  const { journey, phase, mode } = ctx;
  const item = PHASES[phase - 1];
  const heroTitle = title ?? (mode === "future" ? item.title : mode === "done" ? (phase === 6 ? "Bienvenue chez vous !" : item.done) : journey.copy.title);
  const heroCopy = copy ?? (mode === "future" ? PHASE_UPCOMING_COPY[phase - 1] : mode === "done"
    ? (phase === 6 ? "Bienvenue chez vous ! Votre dossier reste accessible." : "Cette étape a été validée dans votre dossier.") : journey.copy.copy);
  const heroBadge = badge ?? (mode === "future" ? "Étape à venir" : mode === "done" ? item.done : currentStatus(journey));
  const badgeTone = tone ?? (mode === "done" ? "done" : mode === "future" ? "future" : "pending");
  return (
    <section className="mv-phase-hero">
      <PhaseArt phase={phase} />
      <span className="mv-phase-kicker">{t("Phase {n} · {title}", { n: phase, title: t(item.title) })}</span>
      <h2 className="mv-phase-title">{t(heroTitle)}</h2>
      <p className="mv-phase-copy">{t(heroCopy)}</p>
      <span className={`mv-state-badge ${badgeTone}`} aria-live="polite">{badgeTone === "done" && <MoveIcon name="check" />}{t(heroBadge)}</span>
    </section>
  );
}

function ActionNow({ ctx, text }: { ctx: Ctx; text?: string }) {
  const t = useT();
  const label = ctx.mode === "future" ? "Prochainement" : ctx.mode === "done" ? "Statut" : "À ce stade";
  const value = text ?? (ctx.mode === "future" ? "Disponible après les étapes précédentes" : ctx.mode === "done" ? "Étape validée" : ctx.journey.copy.owner);
  return <div className={`mv-action-now ${ctx.mode}`}><span>{t(label)}</span><strong>{t(value)}</strong></div>;
}

function StatusCard({ icon, title, copy, meta, done, children }: { icon: string; title: string; copy: string; meta: string; done: boolean; children?: ReactNode }) {
  const t = useT();
  return (
    <section className={`mv-status-card${done ? " done" : ""}`} aria-live="polite">
      <div className="mv-status-head">
        <span className="mv-status-icon" aria-hidden="true">{icon}</span>
        <div><h3>{t(title)}</h3><p>{t(copy)}</p><div className="mv-status-meta">{t(meta)}</div></div>
      </div>
      {children}
    </section>
  );
}

function NextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="mv-next" href={href}>{children}</Link>;
}

function Note({ children }: { children: string }) {
  const t = useT();
  return <p className="mv-note">{t(children)}</p>;
}

const phaseLink = (ctx: Ctx, phase: number) => `/mon-logement/emmenagement/etape/${phase}${ctx.query}`;

// ---------------------------------------------------------------------------
function DepositPhase({ ctx }: { ctx: Ctx }) {
  const t = useT();
  const locale = useIntlLocale();
  const { journey, mode } = ctx;
  const done = mode === "done";
  const payment = journey.initialPayment;
  const amount = done ? journey.initialPaid || payment?.amount_tnd || 0 : payment?.amount_tnd ?? 0;
  const pct = journey.rent > 0 && amount > 0 ? Math.round((amount / journey.rent) * 100) : null;
  const rejected = journey.initialRejected;
  return (
    <>
      <Hero ctx={ctx} {...(rejected ? { title: "Votre paiement n’a pas pu être vérifié.", copy: "Contactez AlmaDwell pour régulariser votre réservation.", tone: "correction" } : {})} />
      <ActionNow ctx={ctx} />
      {amount > 0 && (
        <section className="mv-amount-card warm centered">
          <span className="mv-amount-kicker">{t("Montant de réservation")}</span>
          <div className="mv-amount-value" dir="ltr">{new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(amount)}<small>TND</small></div>
          {pct !== null && <p>{t("{pct} % du loyer mensuel de {rent}", { pct, rent: formatAmount(journey.rent, locale) })}</p>}
        </section>
      )}
      <section className="mv-card">
        <div className="mv-card-head">
          <h3>{t("Paiement de réservation")}</h3>
          <span className="mv-card-icon" aria-hidden="true"><MoveIcon name="receipt" /></span>
        </div>
        <p>{t(done ? "La réception du paiement est validée." : rejected ? "Le justificatif transmis n’a pas pu être rapproché d’un paiement reçu." : "Le justificatif de virement a été transmis pour vérification.")}</p>
        {payment && <p className="mv-card-meta">{t("Référence : {ref}", { ref: payment.reference })}</p>}
      </section>
      <StatusCard done={done} icon={done ? "✓" : "⌛"}
        title={done ? "Paiement validé" : rejected ? "Paiement non validé" : "En attente de vérification"}
        copy={done ? "Votre paiement est validé. Vous pouvez poursuivre votre parcours." : rejected ? "Contactez AlmaDwell pour régulariser votre réservation." : "AlmaDwell vérifie votre justificatif. La réservation n’est pas encore confirmée."}
        meta={done ? "Validation officielle enregistrée" : "Vérification administrative"}>
        {done && <NextLink href={phaseLink(ctx, 2)}>{t("Voir le contrat")}</NextLink>}
      </StatusCard>
      <Note>Votre réservation sera confirmée uniquement après validation du paiement et des conditions requises.</Note>
    </>
  );
}

// ---------------------------------------------------------------------------
function ContractPhase({ ctx }: { ctx: Ctx }) {
  const t = useT();
  const { journey, mode, dossier } = ctx;
  const done = mode === "done";
  const state = journey.state;
  const [sheet, setSheet] = useState<ContractSheetKind>(null);
  const moveIn = journey.moveIn;
  let heading = "Contrat en préparation";
  let sub = "Nous préparons votre contrat. Vous n’avez rien à faire pour le moment.";
  if (done) { heading = "Préparation et relecture validées"; sub = "Les éléments disponibles restent dans votre dossier."; }
  else if (state === "contractsubmitted") { heading = "Accord transmis à AlmaDwell"; sub = "Votre accord a été transmis. La validation officielle reste attendue."; }
  else if (state === "contractchanges") { heading = "Correction demandée"; sub = "Nous avons reçu votre demande de modification. Une nouvelle version doit être préparée."; }
  else if (state === "correction") { heading = "Correction demandée"; sub = "Un élément de votre dossier nécessite une correction."; }
  else if (state === "review") { heading = "Votre contrat est prêt"; sub = "Relisez la version disponible et confirmez-la, ou demandez une correction."; }
  const tone = done ? "done" : state === "review" ? "ready" : state === "correction" ? "correction" : "pending";
  return (
    <>
      <Hero ctx={ctx} />
      <ActionNow ctx={ctx} />
      <section className={`mv-check-card ${tone}`}>
        <div className="mv-check-head">
          <span className="mv-check-icon" aria-hidden="true">{done || state === "review" ? "✓" : state === "correction" ? "!" : "⌛"}</span>
          <div><h3>{t(heading)}</h3><p>{t(sub)}</p></div>
        </div>
        {state === "review" && !done && (
          <div className="mv-check-list">
            {["Relire le contrat ou demander une correction", "Confirmer que les informations sont exactes", "Relire puis confirmer le contrat"].map((label, index) => (
              <div key={label} className={`mv-check-row${index === 2 ? " ready" : ""}`}><b>{index + 1}</b><span>{t(label)}</span></div>
            ))}
          </div>
        )}
        {state === "correction" && !done && moveIn?.correction_message && <p className="mv-correction-text">{moveIn.correction_message}</p>}
        <div className="mv-status-meta">{t(done ? "Préparation validée" : "AlmaDwell s’occupe de la suite.")}</div>
        {done && <NextLink href={phaseLink(ctx, 3)}>{t("Voir le solde")}</NextLink>}
        {!done && state === "review" && <button type="button" className="mv-next" onClick={() => setSheet("contract")}>{t("Relire et confirmer le contrat")}</button>}
        {!done && (state === "contractchanges" || state === "correction") && (
          <button type="button" className="mv-next" onClick={() => setSheet("request")}>{t(state === "correction" ? "Voir la demande" : "Consulter ma demande")}</button>
        )}
        {(done || state === "contractsubmitted") && moveIn?.contract_document && (
          <button type="button" className="mv-next outline" onClick={() => setSheet("contract")}>{t("Voir l’aperçu du contrat")}</button>
        )}
      </section>
      <Note>La signature du contrat et la remise des clés auront lieu lors du même rendez-vous.</Note>
      <ContractSheets dossier={dossier} journey={journey} open={sheet} setOpen={setSheet} refresh={ctx.refresh} />
    </>
  );
}

// ---------------------------------------------------------------------------
function BalancePhase({ ctx }: { ctx: Ctx }) {
  const t = useT();
  const locale = useIntlLocale();
  const { journey, mode } = ctx;
  const done = mode === "done";
  const waiting = journey.state === "balancewait";
  const pct = journey.rent > 0 ? Math.round((journey.due / journey.rent) * 100) : null;
  return (
    <>
      <Hero ctx={ctx} />
      <ActionNow ctx={ctx} />
      <section className="mv-amount-card warm">
        <span className="mv-amount-kicker">{t("Solde du premier mois")}</span>
        <div className="mv-amount-value">{formatAmount(journey.due, locale)}</div>
        <p>{t("Montant restant après le paiement de réservation.")}</p>
        <div className="mv-amount-breakdown">
          <div><span>{t("Loyer")}</span><b>{formatAmount(journey.rent, locale)}</b></div>
          <div><span>{t("Dépôt")}</span><b>{formatAmount(journey.initialPaid, locale)}</b></div>
          <div><span>{pct !== null ? t("Solde {pct} %", { pct }) : t("Solde")}</span><b>{formatAmount(journey.due, locale)}</b></div>
        </div>
      </section>
      {journey.balanceRejected && !done && (
        <p className="mv-alert" role="status"><MoveIcon name="info" />{t("Votre précédent justificatif n’a pas pu être validé. Transmettez un nouveau justificatif.")}</p>
      )}
      <StatusCard done={done} icon={done ? "✓" : "⌛"}
        title={done ? "Solde confirmé" : waiting ? "Paiement en vérification" : "Solde à régler"}
        copy={done ? "La réception du solde est validée." : waiting ? "Aucune nouvelle remise n’est demandée pendant la vérification." : "Consultez les modalités de votre dossier avant tout règlement."}
        meta={done ? "Validation enregistrée" : "AlmaDwell s’occupe de la suite."}>
        {done && <NextLink href={phaseLink(ctx, 4)}>{t("Préparer l’arrivée")}</NextLink>}
        {!done && journey.state === "balance" && <NextLink href={`/mon-logement/emmenagement/solde${ctx.query}`}>{t("Régler le solde")}</NextLink>}
        {waiting && journey.balancePayment && <p className="mv-card-meta">{t("Référence : {ref}", { ref: journey.balancePayment.reference })}</p>}
      </StatusCard>
      <Note>Aucune phase de paiement supplémentaire ne se déclenche automatiquement.</Note>
    </>
  );
}

// ---------------------------------------------------------------------------
function ArrivalPhase({ ctx }: { ctx: Ctx }) {
  const t = useT();
  const locale = useIntlLocale();
  const { journey, mode, dossier } = ctx;
  if (mode === "current") {
    return (
      <>
        <ArrivalChoice leaseId={dossier.lease?.id ?? null} journey={journey} refresh={ctx.refresh} />
        <Note>La signature du contrat et la remise des clés auront lieu lors du même rendez-vous.</Note>
      </>
    );
  }
  const moveIn = journey.moveIn;
  return (
    <>
      <Hero ctx={ctx} title="Arrivée confirmée" copy="Votre date d’arrivée est confirmée. Prochaine étape : la remise des clés." />
      <ActionNow ctx={ctx} />
      <section className="mv-status-card done">
        <div className="mv-status-head">
          <span className="mv-status-icon" aria-hidden="true">✓</span>
          <div><h3>{t("Votre arrivée est confirmée")}</h3><p>{t("Le rendez-vous est validé. Vous pouvez suivre le temps restant avant la remise des clés.")}</p></div>
        </div>
        <div className="mv-info-grid">
          <div><small>{t("Date et heure")}</small><strong>{journey.arrivalDate ? formatDay(journey.arrivalDate, locale) : t("À confirmer")}{moveIn?.appointment_time ? ` · ${moveIn.appointment_time}` : ""}</strong></div>
          <div><small>{t("Point de rendez-vous")}</small><strong>{moveIn?.place || t("À confirmer")}</strong></div>
        </div>
        <div className="mv-status-meta">{t("Étape 4 terminée · prochaine étape : remise des clés")}</div>
        <NextLink href={phaseLink(ctx, 5)}>{t("Voir la remise des clés")}</NextLink>
      </section>
      <Note>La signature du contrat et la remise des clés auront lieu lors du même rendez-vous.</Note>
    </>
  );
}

// ---------------------------------------------------------------------------
function CompletionPhase({ ctx, openDocs }: { ctx: Ctx; openDocs: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const { journey } = ctx;
  const milestones: [string, string][] = [["Dépôt", "Réception confirmée"], ["Contrat", "Préparé et relu"], ["Solde", "Réception confirmée"], ["Clés reçues", "Emménagement validé"]];
  return (
    <>
      <Hero ctx={ctx} badge="Emménagement terminé" />
      <div className="mv-action-now done"><span>{t("À partir de maintenant")}</span><strong>{t("Retrouvez votre logement dans Mon logement")}</strong></div>
      <section className="mv-status-card done">
        <div className="mv-status-head">
          <span className="mv-status-icon" aria-hidden="true">✓</span>
          <div><h3>{t("Bienvenue chez vous !")}</h3><p>{t("Le dossier est finalisé et ses documents restent accessibles.")}</p></div>
        </div>
        <div className="mv-info-grid">
          <div><small>{t("Date d’emménagement")}</small><strong>{journey.arrivalDate ? formatDay(journey.arrivalDate, locale) : t("Date non renseignée")}</strong></div>
          <div><small>{t("Statut")}</small><strong>{t("Logement actif")}</strong></div>
        </div>
      </section>
      <section className="mv-card mv-home-card">
        <div className="mv-home-head"><span className="mv-home-icon"><MoveIcon name="home" /></span><div><h3>{t("Mon logement")}</h3><p>{t("Les documents de votre dossier sont conservés.")}</p></div></div>
        <Link className="mv-next outline" href="/mon-logement">{t("Ouvrir Mon logement")}</Link>
      </section>
      <section className="mv-card">
        <h3>{t("Parcours terminé")}</h3>
        <p>{t("Les principales étapes de votre location sont maintenant confirmées.")}</p>
        <div className="mv-milestones">
          {milestones.map(([title, text]) => <div key={title}><i aria-hidden="true">✓</i><div><strong>{t(title)}</strong><span>{t(text)}</span></div></div>)}
        </div>
      </section>
      <div className="mv-phase-actions">
        <button type="button" className="mv-action" onClick={openDocs}>{t("Consulter mes documents")}<MoveIcon name="arrow" /></button>
        <Link className="mv-action outline" href="/mon-logement/loyer"><MoveIcon name="wallet" />{t("Suivi de loyer")}</Link>
      </div>
    </>
  );
}

function FuturePhase({ ctx }: { ctx: Ctx }) {
  const t = useT();
  return (
    <>
      <Hero ctx={ctx} />
      <ActionNow ctx={ctx} />
      <div className="mv-preview-locked"><h3>{t("Ce qui vous attend")}</h3><p>{t(PHASE_UPCOMING_COPY[ctx.phase - 1])}</p></div>
    </>
  );
}

function PhaseBody({ ctx }: { ctx: Ctx }) {
  const [docs, setDocs] = useState(false);
  const { phase, mode } = ctx;
  let body: ReactNode;
  if (mode === "future") body = <FuturePhase ctx={ctx} />;
  else if (phase === 1) body = <DepositPhase ctx={ctx} />;
  else if (phase === 2) body = <ContractPhase ctx={ctx} />;
  else if (phase === 3) body = <BalancePhase ctx={ctx} />;
  else if (phase === 4) body = <ArrivalPhase ctx={ctx} />;
  else if (phase === 5) body = (
    <>
      <KeysHandover dossier={ctx.dossier} journey={ctx.journey} done={mode === "done"} refresh={ctx.refresh} />
      {mode === "current" && <ActionNow ctx={ctx} />}
    </>
  );
  else body = <CompletionPhase ctx={ctx} openDocs={() => setDocs(true)} />;
  return (
    <>
      {body}
      {docs && <DocumentsSheet dossier={ctx.dossier} journey={ctx.journey} onClose={() => setDocs(false)} />}
    </>
  );
}

// Detail of one of the 6 phases ("Emménagement · Étape n sur 6").
export function PhaseDetail({ phase, wanted }: { phase: number; wanted?: string | null }) {
  const t = useT();
  const { state, retry, refresh } = useMoveIn();
  const dossiers = state.status === "ready" ? state.data.dossiers : [];
  const selected = useSelectedDossier(dossiers, wanted);
  const back = `/mon-logement/emmenagement${selected ? dossierQuery(selected.dossier.case_id) : ""}`;
  return (
    <div className="mv-phase-page">
      <PhaseTop back={back} phase={phase} />
      <div className="mv-phase-main">
        <MoveGate state={state} retry={retry}>
          {() => {
            if (!selected) {
              return (
                <div className="mv-empty">
                  <div className="mv-emblem"><MoveIcon name="home" /></div>
                  <h2>{t("Votre parcours commence ici")}</h2>
                  <p>{t("Vous n’avez pas de dossier d’emménagement en cours. Vous retrouverez ici le suivi de votre réservation lorsqu’un dossier sera disponible.")}</p>
                  <Link href="/mon-logement/visites" className="mv-action">{t("Voir mes visites")}<MoveIcon name="arrow" /></Link>
                </div>
              );
            }
            const { dossier, journey } = selected;
            const mode: Mode = journey.finished || phase < journey.phase ? "done" : phase === journey.phase ? "current" : "future";
            const ctx: Ctx = { dossier, journey, phase, mode, query: dossierQuery(dossier.case_id), refresh };
            return (
              <>
                <PropertySummary dossier={dossier} />
                <JourneyStrip dossier={dossier} phase={phase} current={journey.phase} finished={journey.finished} />
                <PhaseBody ctx={ctx} />
              </>
            );
          }}
        </MoveGate>
      </div>
    </div>
  );
}

export { MOVE_STATES };
