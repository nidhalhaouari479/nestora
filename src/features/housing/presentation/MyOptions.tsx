"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Clock3, Hourglass, Layers, X } from "lucide-react";
import { useRemaining } from "@/features/holds/application/holds";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import type { MyHold } from "../application/my-housing";
import { activeHolds, useMyHousing } from "../application/use-my-housing";
import { HousingGate, HzHeader, HzLocation, HzPhoto } from "./HousingParts";

const HOUR = 3_600_000;
const HISTORY_BADGES: Record<MyHold["status"], string> = { active: "Option active", converted: "Confirmée", expired: "Expirée", released: "Libérée" };

function remainingText(ms: number) {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

function ActiveCard({ hold }: { hold: MyHold }) {
  const t = useT();
  const remaining = useRemaining(hold.expires_at, 0, 30_000);
  return (
    <Link href={`/options/${hold.id}`} className="hz-option-card" aria-label={t("Consulter {title}", { title: hold.listing.title })}>
      <HzPhoto photo={hold.listing.photo} className="hz-option-photo" />
      <span className="hz-option-copy">
        <strong>{hold.listing.title}</strong>
        <HzLocation neighborhood={hold.listing.neighborhood} city={hold.listing.city} />
        <span className="hz-badge">{t("Option active")}</span>
        <span className={`hz-option-time${remaining <= 6 * HOUR ? " urgent" : ""}`}><Clock3 size={14} aria-hidden="true" /><b>{remainingText(remaining)}</b>{t("restantes")}</span>
      </span>
      <span className="hz-card-chev" aria-hidden="true"><ChevronRight size={16} /></span>
    </Link>
  );
}

function HistoryCard({ hold }: { hold: MyHold }) {
  const t = useT();
  const locale = useIntlLocale();
  const closed = hold.closed_at ?? (hold.status === "expired" ? hold.expires_at : hold.created_at);
  return (
    <Link href={`/options/${hold.id}`} className="hz-option-card history">
      <HzPhoto photo={hold.listing.photo} className="hz-option-photo" />
      <span className="hz-option-copy">
        <strong>{hold.listing.title}</strong>
        <HzLocation neighborhood={hold.listing.neighborhood} city={hold.listing.city} />
        <span className="hz-option-date">{new Intl.DateTimeFormat(locale, { timeZone: "Africa/Tunis", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(closed))}</span>
        <span className={`hz-badge${hold.status === "converted" ? "" : " neutral"}`}>{t(HISTORY_BADGES[hold.status])}</span>
      </span>
      <span className="hz-card-chev" aria-hidden="true"><ChevronRight size={16} /></span>
    </Link>
  );
}

function SoonSummary({ holds }: { holds: MyHold[] }) {
  const t = useT();
  // Time left on the first option (refreshed every 30 s); the others are offset from it.
  const first = useRemaining(holds[0]?.expires_at ?? null, 0, 30_000);
  const base = holds[0] ? Date.parse(holds[0].expires_at) : 0;
  const soon = holds.filter((hold) => first + (Date.parse(hold.expires_at) - base) <= 6 * HOUR).length;
  return (
    <div className={`hz-overview-item ${soon ? "urgent" : "calm"}`}>
      <Clock3 size={17} aria-hidden="true" />
      <strong>{soon ? t(soon === 1 ? "{n} expire bientôt" : "{n} expirent bientôt", { n: soon }) : t("Aucune échéance proche")}</strong>
    </div>
  );
}

function Rules({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Dialog title={t("Comprendre votre option")} variant="sheet" onClose={onClose}>
      <button type="button" className="sheet-close" onClick={onClose} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      <p className="dialog-text left">{t("Un temps de réflexion gratuit, pas une réservation exclusive.")}</p>
      <ul className="hz-rules">
        <li><strong>{t("24 h de validité.")}</strong> {t("Le logement reste dans votre parcours mais n’est pas bloqué exclusivement pour vous.")}</li>
        <li><strong>{t("3 étudiants maximum")}</strong> {t("peuvent avoir une option sur le même logement. Le premier qui confirme obtient la priorité.")}</li>
        <li><strong>{t("Décision avant H−3.")}</strong> {t("Confirmez ou libérez avant les trois dernières heures.")}</li>
        <li><strong>{t("Expiration sans action :")}</strong> {t("suspension de 48 h pour l’activation de nouvelles options.")}</li>
      </ul>
      <button type="button" className="hz-action" onClick={onClose}>{t("J’ai compris")}</button>
    </Dialog>
  );
}

function OptionsList({ holds }: { holds: MyHold[] }) {
  const t = useT();
  const [tab, setTab] = useState<"active" | "history">("active");
  const live = activeHolds(holds).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
  const past = holds.filter((hold) => !live.includes(hold))
    .sort((a, b) => (b.closed_at ?? b.expires_at).localeCompare(a.closed_at ?? a.expires_at));

  return (
    <>
      <div className="hz-overview">
        <div className="hz-overview-item active"><Layers size={17} aria-hidden="true" /><strong>{t(live.length === 1 ? "{n} option active" : "{n} options actives", { n: live.length })}</strong></div>
        <SoonSummary holds={live} />
      </div>
      <div className="hz-tabs" role="tablist" aria-label={t("Options")}>
        <button type="button" className="hz-tab" role="tab" id="hz-opt-active" aria-controls="hz-options-panel" aria-selected={tab === "active"} onClick={() => setTab("active")}>{t("En cours ({n})", { n: live.length })}</button>
        <button type="button" className="hz-tab" role="tab" id="hz-opt-history" aria-controls="hz-options-panel" aria-selected={tab === "history"} onClick={() => setTab("history")}>{t("Historique ({n})", { n: past.length })}</button>
      </div>
      <div className="hz-content" role="tabpanel" id="hz-options-panel" aria-labelledby={tab === "active" ? "hz-opt-active" : "hz-opt-history"}>
        {tab === "active" ? (
          live.length ? <div className="hz-option-list">{live.map((hold) => <ActiveCard key={hold.id} hold={hold} />)}</div> : (
            <section className="hz-empty">
              <span className="hz-emblem" aria-hidden="true"><Hourglass size={26} /></span>
              <h2>{t("Aucune option active")}</h2>
              <p>{t(past.length ? "Vos anciennes options restent disponibles dans votre historique." : "Les logements que vous mettez en option apparaîtront ici avec leur temps restant.")}</p>
              <Link href="/explore" className="hz-action">{t("Découvrir les logements")}</Link>
            </section>
          )
        ) : past.length ? (
          <div className="hz-option-list">{past.map((hold) => <HistoryCard key={hold.id} hold={hold} />)}</div>
        ) : (
          <section className="hz-empty">
            <span className="hz-emblem" aria-hidden="true"><Clock3 size={26} /></span>
            <h2>{t("Votre historique est vide")}</h2>
            <p>{t("Vos options confirmées, expirées ou libérées apparaîtront ici.")}</p>
          </section>
        )}
      </div>
    </>
  );
}

export function MyOptions() {
  const { state, retry } = useMyHousing();
  const [rules, setRules] = useState(false);
  return (
    <>
      <HzHeader title="Options 24 h" info={{ label: "Règles de l’option 24 h", onClick: () => setRules(true) }} />
      <HousingGate state={state} retry={retry}>{({ holds }) => <OptionsList holds={holds} />}</HousingGate>
      {rules && <Rules onClose={() => setRules(false)} />}
    </>
  );
}
