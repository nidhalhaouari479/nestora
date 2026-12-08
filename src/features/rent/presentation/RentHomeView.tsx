"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Check, Clock3, FileText, History, Info, TriangleAlert } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { daysBetween, formatAmount, formatDate, formatMonth, type RentLine, type RentView } from "../application/rent";
import { useRent } from "../application/use-rent";
import {
  RENT_HOME, RentDelayNote, RentGate, RentHead, RentLink, RentProperty, RentRing, collectorName, rentStatusLabel, type RentBack,
} from "./RentParts";
import { RentDelaySheet, RentDetailSheet } from "./RentSheets";

type Sheet = { kind: "detail"; line: RentLine } | { kind: "delay" } | null;

// "Mon loyer" (prototype renderRent): current month, status ring, actions, history and documents.
export function RentHomeView({ back = "parent", openDetail = false }: { back?: RentBack; openDetail?: boolean }) {
  const t = useT();
  const { state, refresh, retry } = useRent();
  return (
    <RentGate state={state} retry={retry} title={t("Mon loyer")} back={back}>
      {(view) => <RentHome view={view} back={back} openDetail={openDetail} refresh={refresh} />}
    </RentGate>
  );
}

function RentHome({ view, back, openDetail, refresh }: { view: RentView; back: RentBack; openDetail: boolean; refresh: () => Promise<void> }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { lease, current: line, today } = view;
  const [sheet, setSheet] = useState<Sheet>(openDetail ? { kind: "detail", line } : null);

  const days = daysBetween(today, line.effectiveDue);
  const paid = line.state === "paid";
  const wait = line.state === "checking" || line.state === "ready";
  const critical = !paid && !wait && line.state !== "correction" && days <= 0;
  const tone = paid ? "mint" : wait ? "wait" : critical ? "critical" : line.state === "correction" || days <= 2 ? "warm" : "";

  const message = paid ? t("Le règlement de ce mois a été validé.")
    : line.state === "checking" ? (line.method === "cash"
      ? t("Votre reçu de paiement en espèces est transmis. AlmaDwell vérifie votre paiement.")
      : t("Votre justificatif de virement est transmis. AlmaDwell vérifie votre paiement."))
      : line.state === "ready" ? t("Votre déclaration est enregistrée. Le paiement reste à effectuer lors de la collecte.")
        : line.state === "correction" ? line.correctionNote ?? t("Le justificatif transmis doit être corrigé.")
          : days < 0 ? t("Votre échéance est dépassée. Effectuez ou déclarez votre paiement dès maintenant.")
            : days === 0 ? t("Votre loyer est dû aujourd’hui. Effectuez ou déclarez votre paiement aujourd’hui pour éviter un retard.")
              : days <= 2 ? t("Votre échéance approche. Retrouvez ici les modalités de règlement.")
                : t("Votre prochaine échéance est le {date}.", { date: formatDate(line.effectiveDue, locale, "short") });

  const canDelay = (line.state === "due" || line.state === "ready" || line.state === "correction") && !line.delay;
  const primary = `rent-btn${critical ? " urgent" : ""}`;
  const historyCount = view.history.length;

  const closeSheet = () => {
    setSheet(null);
    if (openDetail) router.replace(pathname, { scroll: false });
  };

  return (
    <div className="rent-page">
      <RentHead title={t("Mon loyer")} back={back} />
      <RentProperty lease={lease} />
      <div className="rent-label">{t("Votre loyer")} <small>{paid ? t("Mois confirmé") : t("Mois en cours")}</small></div>

      {critical && (
        <div className={`rent-alert ${days < 0 ? "late" : "today"}`} role="alert">
          <TriangleAlert size={18} aria-hidden="true" />
          <div>
            <strong>{days < 0 ? t("Échéance dépassée") : t("Paiement dû aujourd’hui")}</strong>
            <span>{days < 0
              ? t("Ce paiement n’a pas encore été confirmé. Régularisez la situation ou transmettez votre justificatif immédiatement.")
              : t("Votre loyer doit être réglé aujourd’hui. Effectuez ou déclarez votre paiement pour éviter un retard.")}</span>
          </div>
        </div>
      )}

      <section className={`rent-hero ${tone}`} aria-label={t("Loyer de {month}", { month: formatMonth(line.month, locale) })}>
        <div className="rent-hero-top">
          <span>{critical ? <TriangleAlert size={17} aria-hidden="true" /> : <CalendarDays size={17} aria-hidden="true" />}{formatMonth(line.month, locale)}</span>
          <small>{paid ? t("Validé") : wait ? t("Suivi en cours") : critical ? (days < 0 ? t("Urgent") : t("Aujourd’hui")) : t("Échéance")}</small>
        </div>
        <div className="rent-hero-body">
          <div>
            <div className="rent-amount-label">{paid ? t("Montant confirmé") : t("Montant du loyer")}</div>
            <div className="rent-amount">{formatAmount(paid ? line.rent : line.amount, locale)} <small>TND</small></div>
            <span className="rent-chip">
              {paid ? <Check size={13} aria-hidden="true" /> : critical ? <TriangleAlert size={13} aria-hidden="true" /> : line.state === "correction" ? <Info size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
              {rentStatusLabel(line, today, t)}
            </span>
          </div>
          <RentRing line={line} lease={lease} today={today} />
        </div>
        <div className="rent-hero-foot">{message}</div>
      </section>

      <RentDelayNote line={line} />

      {paid ? (
        <button type="button" className={primary} onClick={() => setSheet({ kind: "detail", line })}>{t("Consulter mes justificatifs")} <ArrowRight size={17} aria-hidden="true" /></button>
      ) : line.state === "checking" ? (
        <button type="button" className={primary} onClick={() => setSheet({ kind: "detail", line })}>{t("Suivre mon paiement")} <ArrowRight size={17} aria-hidden="true" /></button>
      ) : line.state === "ready" ? (
        <Link className={primary} href={`${RENT_HOME}/payer?mode=cash-declare`}>{t("Déclarer mon paiement")} <ArrowRight size={17} aria-hidden="true" /></Link>
      ) : line.state === "correction" ? (
        <Link className={primary} href={`${RENT_HOME}/payer?mode=${line.method === "cash" ? "cash-declare" : "bank"}`}>{t("Corriger mon justificatif")} <ArrowRight size={17} aria-hidden="true" /></Link>
      ) : (
        <Link className={primary} href={`${RENT_HOME}/payer`}>{t("Gérer mon paiement")} <ArrowRight size={17} aria-hidden="true" /></Link>
      )}
      {canDelay && (
        <button type="button" className="rent-btn outline" onClick={() => setSheet({ kind: "delay" })}>{t("Demander un délai")} <Clock3 size={17} aria-hidden="true" /></button>
      )}

      <div className="rent-label">{t("Vos paiements")} <small>{t("Documents & historique")}</small></div>
      <RentLink icon={<History size={20} />} title={t("Historique des loyers")} href={`${RENT_HOME}/historique`}
        sub={historyCount ? t("{n} mois précédents · justificatifs", { n: historyCount }) : t("Aucun mois précédent pour le moment")} />
      <RentLink icon={<FileText size={20} />} title={t("Mes justificatifs")} sub={t("Retrouvez vos documents de paiement")} href={`${RENT_HOME}/documents`} />
      <p className="rent-page-note">{t("Collecte du loyer : {collector}.", { collector: collectorName(lease.collected_by, t) })}</p>

      {sheet?.kind === "detail" && <RentDetailSheet line={sheet.line} view={view} onClose={closeSheet} />}
      {sheet?.kind === "delay" && (
        <RentDelaySheet line={line} view={view} onClose={() => setSheet(null)} onDone={() => { setSheet(null); void refresh(); }} />
      )}
    </div>
  );
}
