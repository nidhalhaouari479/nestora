"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3 } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { VisitQuotaNote } from "@/features/visits/presentation/VisitQuotaNote";
import { HISTORY_LABELS, isActiveVisit, visitDisplayTime, visitHistoryKind, type MyCase, type MyVisit } from "../application/my-housing";
import { daysUntil, longDay } from "../application/visit-format";
import { useMyHousing } from "../application/use-my-housing";
import { HousingGate, HzHeader, HzLocation, HzPhoto } from "./HousingParts";
import { VisitHistorySheet } from "./VisitTracking";

const STATUS_LABELS: Record<MyVisit["status"], string> = {
  requested: "En attente de confirmation",
  slot_confirmation: "En attente de confirmation",
  confirmed: "Visite confirmée",
  completed: "Visite effectuée",
  cancelled: "Visite annulée",
};

// Chip colour: green by default, amber while something is pending, red when cancelled, grey when the search goes on.
export function visitChipTone(visit: MyVisit) {
  if (visit.status === "requested" || visit.status === "slot_confirmation") return "pending";
  if (visit.status === "confirmed") return "confirmed";
  const kind = visitHistoryKind(visit);
  return kind === "cancelled" ? "cancelled" : kind === "interested" || kind === "verifying" ? "warning" : kind === "search" ? "muted" : "completed";
}

export function VisitChip({ visit }: { visit: MyVisit }) {
  const t = useT();
  return <span className={`hz-chip ${visitChipTone(visit)}`}>{t(STATUS_LABELS[visit.status])}</span>;
}

export { visitDisplayTime };

// Active visits open their own page; past visits (onOpen) open the detail sheet over the list.
function VisitCard({ visit, onOpen }: { visit: MyVisit; onOpen?: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const pending = visit.status === "requested" || visit.status === "slot_confirmation";
  const alternatives = visit.status === "slot_confirmation" && (visit.alternative_slots?.length ?? 0) > 0;
  const when = visitDisplayTime(visit);
  const kind = visitHistoryKind(visit);
  const historyTone = kind === "cancelled" ? "cancelled" : kind === "interested" || kind === "verifying" ? "pending" : "";
  const label = `${visit.listing.title} · ${t(STATUS_LABELS[visit.status])}`;

  const content = (
    <>
      <span className="hz-visit-main">
        <HzPhoto photo={visit.listing.photo} className="hz-visit-photo" />
        <span className="hz-visit-copy">
          <strong className="hz-visit-title">{visit.listing.title}</strong>
          <HzLocation neighborhood={visit.listing.neighborhood} city={visit.listing.city} />
          <VisitChip visit={visit} />
        </span>
        <ChevronRight className="hz-chev" size={18} aria-hidden="true" />
      </span>
      {visit.status === "confirmed" ? (
        <span className="hz-appointment">
          <span className="hz-dateicon" aria-hidden="true"><CalendarDays size={18} /></span>
          <span><strong>{longDay(when, locale)}</strong><small>{visit.slot_start} – {visit.slot_end} · {t("Rendez-vous confirmé")}</small></span>
          <span className="hz-side">{t("J−{n}", { n: daysUntil(when) })}</span>
        </span>
      ) : pending ? (
        <span className="hz-appointment pending">
          <span className="hz-dateicon" aria-hidden="true"><Clock3 size={18} /></span>
          <span>
            <strong>{alternatives ? t("2 créneaux proposés") : t(visit.proposed_slots.length === 1 ? "{n} créneau transmis" : "{n} créneaux transmis", { n: visit.proposed_slots.length })}</strong>
            <small>{t(alternatives ? "Choisissez un créneau proposé" : "En attente du retour du propriétaire")}</small>
          </span>
        </span>
      ) : (
        <span className={`hz-appointment ${historyTone}`}>
          <span className="hz-dateicon" aria-hidden="true"><CalendarDays size={18} /></span>
          <span><strong>{longDay(when, locale)}</strong><small className={`hz-history-outcome ${kind}`}>{t(HISTORY_LABELS[kind])}</small></span>
        </span>
      )}
    </>
  );

  return onOpen
    ? <button type="button" className="hz-visit" aria-label={label} aria-haspopup="dialog" onClick={onOpen}>{content}</button>
    : <Link href={`/mon-logement/visites/${visit.id}`} className="hz-visit" aria-label={label}>{content}</Link>;
}

function Empty({ title, text }: { title: string; text: string }) {
  const t = useT();
  return (
    <section className="hz-empty">
      <span className="hz-emblem" aria-hidden="true"><CalendarDays size={26} /></span>
      <h2>{t(title)}</h2>
      <p>{t(text)}</p>
    </section>
  );
}

function VisitList({ visits, cases, refresh, initialTab }: { visits: MyVisit[]; cases: MyCase[]; refresh: () => Promise<void>; initialTab: "active" | "history" }) {
  const t = useT();
  const [tab, setTab] = useState(initialTab);
  const [openId, setOpenId] = useState<string | null>(null);
  const closeSheet = useCallback(() => setOpenId(null), []);
  // Read from the latest list, so the sheet follows a change (e.g. « Je ne souhaite plus réserver »).
  const opened = openId ? visits.find((visit) => visit.id === openId && !isActiveVisit(visit.status)) : undefined;
  const active = visits.filter((visit) => isActiveVisit(visit.status));
  const history = visits.filter((visit) => !isActiveVisit(visit.status));
  const confirmed = active.filter((visit) => visit.status === "confirmed").length;
  const pending = active.length - confirmed;
  const shown = tab === "active" ? active : history;

  return (
    <>
      <div className="hz-summary">
        <div><CalendarDays size={17} aria-hidden="true" /><span>{t(confirmed === 1 ? "{n} visite confirmée" : "{n} visites confirmées", { n: confirmed })}</span></div>
        <div><Clock3 size={17} aria-hidden="true" /><span>{t("{n} en attente", { n: pending })}</span></div>
      </div>
      <div className="hz-tabs" role="tablist" aria-label={t("Mes visites")}>
        <button type="button" className="hz-tab" role="tab" id="hz-tab-active" aria-controls="hz-visits-panel" aria-selected={tab === "active"} onClick={() => setTab("active")}>{t("En cours ({n})", { n: active.length })}</button>
        <button type="button" className="hz-tab" role="tab" id="hz-tab-history" aria-controls="hz-visits-panel" aria-selected={tab === "history"} onClick={() => setTab("history")}>{t("Historique ({n})", { n: history.length })}</button>
      </div>
      <div className="hz-content" role="tabpanel" id="hz-visits-panel" aria-labelledby={tab === "active" ? "hz-tab-active" : "hz-tab-history"}>
        {shown.length > 0
          ? shown.map((visit) => <VisitCard key={visit.id} visit={visit} onOpen={tab === "history" ? () => setOpenId(visit.id) : undefined} />)
          : tab === "active"
            ? <Empty title="Aucune visite en cours" text="Vos demandes et rendez-vous apparaîtront ici." />
            : <Empty title="Votre historique est vide" text="Vos visites passées seront disponibles ici." />}
        {tab === "active" && <VisitQuotaNote />}
      </div>
      {opened && <VisitHistorySheet visit={opened} cases={cases} refresh={refresh} onClose={closeSheet} />}
    </>
  );
}

export function MyVisits({ initialTab = "active" }: { initialTab?: "active" | "history" }) {
  const { state, retry, refresh } = useMyHousing();
  return (
    <>
      <HzHeader title="Mes visites" />
      <HousingGate state={state} retry={retry}>{({ visits, cases }) => <VisitList visits={visits} cases={cases} refresh={refresh} initialTab={initialTab} />}</HousingGate>
    </>
  );
}
