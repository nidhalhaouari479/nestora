"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Check, ChevronRight, Clock3, Download, FileText, House, Loader2, MapPin, X } from "lucide-react";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import type { TFunction } from "@/shared/i18n/translate";
import type { RentLoadState } from "../application/use-rent";
import {
  daysBetween, formatAmount, formatDate, formatMonth, nextDue, proofUrl, rentErrorMessage, RentActionError,
  type Collector, type RentDocument, type RentLease, type RentLine, type RentView,
} from "../application/rent";

export const RENT_HOME = "/mon-logement/loyer";

export type RentBack = "parent" | "rent" | "move";

const BACKS: Record<RentBack, { href: string; label: string }> = {
  parent: { href: "/mon-logement", label: "Mon logement" },
  move: { href: "/mon-logement/emmenagement", label: "Emménagement" },
  rent: { href: RENT_HOME, label: "Mon loyer" },
};

export function collectorName(collector: Collector, t: TFunction) {
  return collector === "direct" ? t("Propriétaire autorisé") : "AlmaDwell";
}

// Header of every rent screen: back link + wordmark, title and optional subtitle.
export function RentHead({ title, sub, back = "rent" }: { title: string; sub?: string; back?: RentBack }) {
  const t = useT();
  const target = BACKS[back];
  return (
    <header className="rent-head">
      <div className="rent-top">
        <Link className="rent-back" href={target.href}><ArrowLeft size={17} aria-hidden="true" />{t(target.label)}</Link>
        <span className="rent-brand"><Wordmark /></span>
      </div>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

export function RentEmpty({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="rent-empty">
      <span className="rent-icon" aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}

// Loading, signed-out, not-yet-available, error and no-lease states shared by the rent screens.
export function RentGate({ state, retry, title, back = "rent", children }: {
  state: RentLoadState; retry: () => void; title: string; back?: RentBack; children: (view: RentView) => ReactNode;
}) {
  const t = useT();
  if (state.status === "ready") return <>{children(state.view)}</>;
  let body: ReactNode;
  if (state.status === "loading") {
    body = <p className="rent-loading" role="status"><Loader2 className="rent-spin" size={20} aria-hidden="true" />{t("Chargement de votre loyer…")}</p>;
  } else if (state.status === "anonymous") {
    body = (
      <RentEmpty icon={<House size={22} />} title={t("Connectez-vous")} text={t("Connectez-vous pour suivre vos loyers et vos justificatifs.")}>
        <Link href="/auth" className="rent-btn outline">{t("Se connecter")}</Link>
      </RentEmpty>
    );
  } else if (state.status === "unavailable") {
    body = <RentEmpty icon={<Clock3 size={22} />} title={t("Bientôt disponible")} text={t("Le suivi du loyer sera bientôt disponible.")} />;
  } else if (state.status === "error") {
    body = (
      <RentEmpty icon={<House size={22} />} title={t("Chargement impossible")} text={t("Impossible de charger votre loyer pour le moment.")}>
        <button type="button" className="rent-btn outline" onClick={retry}>{t("Réessayer")}</button>
      </RentEmpty>
    );
  } else {
    body = <RentEmpty icon={<House size={22} />} title={t("Votre location n’a pas encore commencé")} text={t("Vos échéances et justificatifs apparaîtront ici après votre emménagement.")} />;
  }
  return (
    <div className="rent-page">
      <RentHead title={title} back={back} />
      {body}
    </div>
  );
}

export function RentProperty({ lease }: { lease: RentLease }) {
  const t = useT();
  const listing = lease.listing;
  const place = [listing?.neighborhood, listing?.city].filter(Boolean).join(", ");
  return (
    <div className="rent-property">
      <span className="rent-property-photo" role="img" aria-label={listing?.title ?? t("Logement")}
        style={{ backgroundImage: `url('${listing?.photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: listing?.photo?.position }} />
      <div>
        <h3>{listing?.title ?? t("Logement")}</h3>
        {place && <p className="rent-location"><MapPin size={13} aria-hidden="true" />{place}</p>}
        <div className="rent-property-period">{t("Location active")} · {lease.reference}</div>
      </div>
    </div>
  );
}

export function rentStatusLabel(line: RentLine, today: string, t: TFunction) {
  if (line.state === "due") {
    const days = daysBetween(today, line.effectiveDue);
    return days < 0 ? t("Échéance dépassée") : days === 0 ? t("À régler aujourd’hui") : t("À venir");
  }
  return t({ ready: "En attente de collecte", checking: "Paiement en vérification", paid: "Paiement confirmé", correction: "Action requise" }[line.state]);
}

// Half ring with the due day in its centre (prototype rentRing).
export function RentRing({ line, lease, today }: { line: RentLine; lease: RentLease; today: string }) {
  const t = useT();
  const locale = useIntlLocale();
  const paid = line.state === "paid";
  const date = paid ? nextDue(line, lease) : line.effectiveDue;
  const days = daysBetween(today, date);
  const waiting = line.state === "checking" || line.state === "ready" || line.state === "correction";
  const urgent = !paid && !waiting && days <= 0;
  const value = Math.max(0, Math.min(1, (30 - Math.max(0, days)) / 30));
  const tone = paid ? "paid" : waiting ? "wait" : urgent ? "urgent" : days <= 2 ? "near" : "normal";
  const caption = paid ? t("Prochaine échéance") : waiting ? t("Échéance prévue") : days < 0 ? t("Date dépassée")
    : days === 0 ? t("Aujourd’hui") : days === 1 ? t("Demain") : t("{n} jours restants", { n: days });
  const [, , d] = date.split("-").map(Number);
  const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)).replace(".", "");
  return (
    <div className={`rent-ring is-${tone}`}>
      <svg viewBox="0 0 104 92" aria-hidden="true">
        <path className="rent-ring-track" d="M17 77 A43 43 0 1 1 87 77" fill="none" strokeWidth="7" strokeLinecap="round" pathLength={100} />
        <path className="rent-ring-value" d="M17 77 A43 43 0 1 1 87 77" fill="none" strokeWidth="7" strokeLinecap="round" pathLength={100} strokeDasharray={`${value * 100} 100`} />
      </svg>
      <div className="rent-ring-date"><strong>{d}</strong><span>{month}</span></div>
      <div className="rent-ring-caption">{caption}</div>
    </div>
  );
}

export function RentDelayNote({ line }: { line: RentLine }) {
  const t = useT();
  const locale = useIntlLocale();
  const delay = line.delay;
  if (!delay) return null;
  const title = { pending: "Délai demandé", approved: "Délai accordé", rejected: "Demande refusée", reported: "Retard signalé" }[delay.status];
  const copy = {
    pending: t("Demande en attente de décision. Votre échéance reste le {date}.", { date: formatDate(line.due, locale) }),
    approved: t("Nouvelle échéance accordée : {date}.", { date: formatDate(delay.requested_date, locale) }),
    rejected: t("Votre demande n’a pas été accordée. L’échéance initiale reste applicable."),
    reported: t("Votre retard a été signalé. L’échéance initiale reste applicable."),
  }[delay.status];
  return (
    <div className="rent-note">
      <strong>{t(title)}</strong>
      {copy}
      {delay.status === "rejected" && delay.decision_note && <span className="rent-note-extra">{delay.decision_note}</span>}
    </div>
  );
}

export function RentLink({ icon, title, sub, href }: { icon: ReactNode; title: string; sub: string; href: string }) {
  return (
    <Link className="rent-link" href={href}>
      <span className="rent-icon" aria-hidden="true">{icon}</span>
      <div><strong>{title}</strong><small>{sub}</small></div>
      <ChevronRight className="rent-chev" size={16} aria-hidden="true" />
    </Link>
  );
}

// Opens one of the student's own proofs (signed link) or the AlmaDwell confirmation page.
export function RentDocRow({ doc }: { doc: RentDocument }) {
  const t = useT();
  const [error, setError] = useState("");
  const title = t(doc.title);

  async function open(download: boolean) {
    setError("");
    if (doc.kind === "official") {
      window.open(`${RENT_HOME}/recu?mois=${doc.lineMonth.slice(0, 7)}${download ? "&print=1" : ""}`, "_blank", "noopener");
      return;
    }
    if (!doc.path) return;
    const tab = download ? null : window.open("about:blank", "_blank");
    try {
      const url = await proofUrl(doc.path, download ? doc.fileName ?? "justificatif" : undefined);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (cause) {
      tab?.close();
      setError(t(rentErrorMessage(cause instanceof RentActionError ? cause.code : "error")));
    }
  }

  return (
    <div className="rent-doc">
      <FileText size={19} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <small>{doc.kind === "official" ? t("Document AlmaDwell") : doc.fileName ?? t("Justificatif")}</small>
        {error && <small className="rent-doc-error" role="alert">{error}</small>}
      </div>
      <button type="button" onClick={() => void open(false)} aria-label={t("Consulter {title}", { title })}>{t("Voir")}</button>
      <button type="button" onClick={() => void open(true)} aria-label={t("Télécharger {title}", { title })}><Download size={17} aria-hidden="true" /></button>
    </div>
  );
}

export function RentMonthRow({ line, today, onOpen }: { line: RentLine; today: string; onOpen: (line: RentLine) => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const method = line.method ? `${line.method === "cash" ? t("Espèces") : t("Virement")} · ` : "";
  const when = line.paidDate ? formatDate(line.paidDate, locale) : t("Échéance {date}", { date: formatDate(line.effectiveDue, locale, "short") });
  return (
    <article className="rent-month">
      <button type="button" className="rent-month-head" onClick={() => onOpen(line)}>
        <span className="rent-icon" aria-hidden="true"><CalendarDays size={20} /></span>
        <div>
          <strong>{formatMonth(line.month, locale)}</strong>
          <small>{method}{when}</small>
          <span className={`rent-state ${line.state === "paid" ? "ok" : ""}`}>
            {line.state === "paid" ? <Check size={11} aria-hidden="true" /> : <Clock3 size={11} aria-hidden="true" />}
            {rentStatusLabel(line, today, t)}
          </span>
        </div>
        <strong className="rent-month-amount">{formatAmount(line.rent, locale)} TND</strong>
        <ChevronRight className="rent-chev" size={16} aria-hidden="true" />
      </button>
      {line.documents.map((doc) => <RentDocRow key={doc.key} doc={doc} />)}
    </article>
  );
}

// Bottom sheet (prototype open()): Escape, backdrop and the close button close it; focus returns.
export function RentSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div className="rent-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} className="rent-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="rent-handle" aria-hidden="true" />
        <div className="rent-sheethead">
          <span id={titleId}>{title}</span>
          <button type="button" className="rent-round" onClick={onClose} aria-label={t("Fermer")}><X size={18} aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
