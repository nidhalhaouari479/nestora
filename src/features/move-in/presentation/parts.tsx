"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { Loader2, X } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { PHASES, type MoveDossier } from "../domain/journey";
import type { MoveInState } from "../application/use-move-in";
import { dossierQuery } from "../application/use-move-in";

// Line icons of the prototype (24×24, stroke = currentColor).
const PATHS: Record<string, string> = {
  wallet: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 9h18M21 12h-5v4h5"/>',
  file: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
  calendar: '<rect x="4" y="6" width="16" height="15" rx="2"/><path d="M8 3v6M16 3v6M4 11h16"/>',
  key: '<circle cx="8" cy="9" r="4"/><path d="m11 12 9 9m-4-4 3-3m-6 0 3-3"/>',
  homecheck: '<path d="m3 10 9-7 9 7v10h-18z"/><path d="m8 13 3 3 5-6"/>',
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m14 6-6 6 6 6"/><path d="M8 12h12"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9S4 17 4 12V6zM8 12l3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  pin: '<path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
};

export function MoveIcon({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`mv-icon${className ? ` ${className}` : ""}`} fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: PATHS[name] ?? PATHS.info }} />
  );
}

// Illustrations of the phase detail screens (prototype phaseTemplates).
const ART: string[] = [
  '<svg viewBox="0 0 120 100"><rect x="31" y="18" width="55" height="65" rx="7" fill="#fffdf9" stroke="#17466d" stroke-width="3"/><path d="M42 35h32M42 47h24M42 59h29" stroke="#c6a445" stroke-width="3" stroke-linecap="round"/><path d="M47 72h21" stroke="#00547c" stroke-width="4" stroke-linecap="round"/><path d="m83 25 8 7-8 7" fill="none" stroke="#d96e56" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="71" r="12" fill="#f3cc74" stroke="#a78322" stroke-width="2"/><path d="M23 64v14M19 68h7a3 3 0 0 1 0 6h-7" fill="none" stroke="#765909" stroke-width="2" stroke-linecap="round"/></svg>',
  '<svg viewBox="0 0 120 100"><rect x="31" y="13" width="58" height="70" rx="7" fill="#fffdf9" stroke="#17466d" stroke-width="3"/><path d="M44 30h31M44 42h26M44 54h32" stroke="#c6a445" stroke-width="3" stroke-linecap="round"/><path d="M44 68h17" stroke="#00547c" stroke-width="4" stroke-linecap="round"/><path d="M76 67l6 6 11-13" fill="none" stroke="#00547c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><g fill="#f3cc74" stroke="#a78322" stroke-width="1.5"><path d="M22 21l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M98 40l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g></svg>',
  '<svg viewBox="0 0 120 100"><rect x="28" y="23" width="64" height="53" rx="9" fill="#fffdf9" stroke="#17466d" stroke-width="3"/><path d="M42 42h36M42 53h24" stroke="#c6a445" stroke-width="3" stroke-linecap="round"/><circle cx="78" cy="65" r="9" fill="#f3cc74" stroke="#a78322" stroke-width="2"/><path d="M74 65l3 3 6-7" fill="none" stroke="#17466d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><g fill="#f3cc74" stroke="#a78322" stroke-width="1.5"><path d="M18 26l3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/><path d="M101 35l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g></svg>',
  '<svg viewBox="0 0 120 100"><path d="M28 48l32-28 32 28v35H28z" fill="#fffdf9" stroke="#17466d" stroke-width="3" stroke-linejoin="round"/><path d="M21 49l39-35 39 35" fill="none" stroke="#17466d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="54" y="56" width="13" height="27" rx="3" fill="#f3cc74" stroke="#a78322" stroke-width="2"/><circle cx="73" cy="68" r="3" fill="#17466d"/><path d="M39 83h42" stroke="#00547c" stroke-width="4" stroke-linecap="round"/><g fill="#f3cc74" stroke="#a78322" stroke-width="1.5"><path d="M17 22l3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/><path d="M101 38l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g></svg>',
  '<svg viewBox="0 0 130 100"><g fill="#f3cc74" stroke="#a78322" stroke-width="1.5"><path d="M21 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M111 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M101 74l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g><g fill="none" stroke="#17466d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><circle cx="48" cy="48" r="14" fill="#f3cc74"/><path d="M59 59l40 29M82 75l9-9M91 83l9-9"/><path d="M42 43l8 8" stroke="#fffdf9"/></g></svg>',
  '<svg viewBox="0 0 130 100"><g fill="#f3cc74" stroke="#a78322" stroke-width="1.5"><path d="M21 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M111 34l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M102 75l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g><g fill="none" stroke="#17466d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M25 53l19-17 19 17v25H25z" fill="#fffdf9"/><path d="M19 53l25-22 25 22"/><path d="M38 78V61h12v17" fill="#f3cc74"/><path d="M80 48l7 7 15-18" stroke="#00618c" stroke-width="5"/></g></svg>',
];

export function PhaseArt({ phase }: { phase: number }) {
  return <div className="mv-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ART[phase - 1] ?? ART[0] }} />;
}

// Header of the move-in screens: back link + AlmaDwell wordmark + big title.
export function MoveHead({ back, backLabel, title, sub }: { back: string; backLabel: string; title: string; sub?: string }) {
  const t = useT();
  return (
    <header className="mv-head">
      <div className="mv-top">
        <Link className="mv-back" href={back}><MoveIcon name="back" />{t(backLabel)}</Link>
        <Wordmark className="mv-brand" />
      </div>
      <h1>{t(title)}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

// Compact header of a phase detail: round back button + "Emménagement · Étape n sur 6".
export function PhaseTop({ back, phase }: { back: string; phase: number }) {
  const t = useT();
  return (
    <header className="mv-phase-top">
      <Link className="mv-round-back" href={back} aria-label={t("Retour")}><MoveIcon name="back" /></Link>
      <p>{t("Emménagement")}<small>{t("Étape {n} sur 6", { n: phase })}</small></p>
      <span aria-hidden="true" />
    </header>
  );
}

export function photoStyle(dossier: MoveDossier) {
  const photo = dossier.listing?.photo;
  return { backgroundImage: `url('${photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: photo?.position ?? "center" };
}

export function locationLabel(dossier: MoveDossier) {
  return [dossier.listing?.neighborhood, dossier.listing?.city].filter(Boolean).join(", ");
}

export function PropertySummary({ dossier }: { dossier: MoveDossier }) {
  const t = useT();
  return (
    <section className="mv-property">
      <span className="mv-property-thumb" role="img" aria-label={dossier.listing?.title ?? t("Logement")} style={photoStyle(dossier)} />
      <div>
        <strong>{dossier.listing?.title ?? t("Mon dossier de location")}</strong>
        <span><MoveIcon name="pin" />{locationLabel(dossier) || dossier.case_reference}</span>
      </div>
    </section>
  );
}

// Six-dot progress shown on every phase detail; each dot opens its phase.
export function JourneyStrip({ dossier, phase, current, finished }: { dossier: MoveDossier; phase: number; current: number; finished: boolean }) {
  const t = useT();
  return (
    <section className="mv-strip" aria-label={t("Votre parcours jusqu’à l’emménagement")}>
      <span className="mv-strip-label">{t("Votre parcours jusqu’à l’emménagement")}</span>
      <ol>
        {PHASES.map((item, index) => {
          const n = index + 1;
          const done = finished || n < current;
          const now = !finished && n === current;
          return (
            <li key={item.title} className={`${done ? "is-done" : now ? "is-current" : ""}${n === phase ? " is-open" : ""}`}>
              <Link href={`/mon-logement/emmenagement/etape/${n}${dossierQuery(dossier.case_id)}`} aria-label={t(item.title)} aria-current={n === phase ? "page" : undefined}>
                <span className="mv-strip-dot">{done ? <MoveIcon name="check" /> : n}</span>
                <small>{t(item.short)}</small>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Loading / signed-out / error states of the move-in screens.
export function MoveGate({ state, retry, children }: { state: MoveInState; retry: () => void; children: (data: Extract<MoveInState, { status: "ready" }>["data"]) => ReactNode }) {
  const t = useT();
  if (state.status === "loading") {
    return <p className="mv-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />{t("Chargement de votre dossier…")}</p>;
  }
  if (state.status === "anonymous") {
    return (
      <div className="mv-empty">
        <div className="mv-emblem"><MoveIcon name="user" /></div>
        <h2>{t("Connectez-vous")}</h2>
        <p>{t("Connectez-vous pour retrouver le suivi de votre dossier d’emménagement.")}</p>
        <Link href="/auth" className="mv-action">{t("Se connecter")}<MoveIcon name="arrow" /></Link>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="mv-empty">
        <div className="mv-emblem"><MoveIcon name="info" /></div>
        <h2>{t("Chargement impossible")}</h2>
        <p>{t("Impossible de charger votre dossier pour le moment.")}</p>
        <button type="button" className="mv-action" onClick={retry}>{t("Réessayer")}</button>
      </div>
    );
  }
  return <>{children(state.data)}</>;
}

// Bottom sheet dialog (Escape / backdrop close, focus on open).
export function Sheet({ title, onClose, children, labelledBy = "mv-sheet-title" }: { title: string; onClose: () => void; children: ReactNode; labelledBy?: string }) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  return (
    <div className="mv-sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="mv-sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy} ref={panel} tabIndex={-1}>
        <span className="mv-sheet-grip" aria-hidden="true" />
        <div className="mv-sheet-head">
          <h2 id={labelledBy}>{title}</h2>
          <button type="button" className="mv-sheet-close" onClick={onClose} aria-label={t("Fermer")}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// "15 septembre 2027" from an ISO date (no time zone shift).
export function formatDay(iso: string | null | undefined, locale: string, withWeekday = false) {
  if (!iso) return "";
  return new Intl.DateTimeFormat(locale, { ...(withWeekday ? { weekday: "long" as const } : {}), day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
}

export function formatAmount(amount: number, locale: string) {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(amount)} TND`;
}
