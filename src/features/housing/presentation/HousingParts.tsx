"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Info, Loader2, Lock, MapPin } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import type { HousingState } from "../application/use-my-housing";
import type { MyHousing, Tone } from "../application/my-housing";

type Photo = { url: string; position: string } | null | undefined;

const FALLBACK_PHOTO = "/images/listings/studio-thumb.jpg";

export function Pill({ label, tone }: { label: string; tone: Tone | "blue" }) {
  const t = useT();
  return <span className={`housing-pill tone-${tone}`}>{t(label)}</span>;
}

export function Thumb({ photo, title, size = "md" }: { photo: Photo; title: string; size?: "md" | "lg" }) {
  return (
    <span className={`mh-thumb mh-thumb-${size}`} role="img" aria-label={title}
      style={{ backgroundImage: `url('${photo?.url ?? FALLBACK_PHOTO}')`, backgroundPosition: photo?.position }} />
  );
}

// Listing photo for the redesigned screens (decorative: the title is always next to it).
export function HzPhoto({ photo, className = "" }: { photo: Photo; className?: string }) {
  return <span className={`hz-photo ${className}`} aria-hidden="true" style={{ backgroundImage: `url('${photo?.url ?? FALLBACK_PHOTO}')`, backgroundPosition: photo?.position ?? "center" }} />;
}

// "Manzel Temim, Nabeul" with a pin.
export function HzLocation({ neighborhood, city }: { neighborhood?: string | null; city?: string | null }) {
  const text = [neighborhood, city].filter(Boolean).join(", ");
  if (!text) return null;
  return <span className="hz-location"><MapPin size={13} aria-hidden="true" />{text}</span>;
}

// Prototype header: round back button, breadcrumb, optional info button, big title and subtitle.
export function HzHeader({ title, subtitle, back = "/mon-logement", crumb = "Mon logement", info }: {
  title: string; subtitle?: string; back?: string; crumb?: string; info?: { label: string; onClick: () => void };
}) {
  const t = useT();
  return (
    <header className="hz-header">
      <div className="hz-topline">
        <Link className="hz-round" href={back} aria-label={t("Retour")}><ArrowLeft size={19} aria-hidden="true" /></Link>
        <span className="hz-breadcrumb">{t(crumb)}</span>
        {info && <button type="button" className="hz-round" onClick={info.onClick} aria-label={t(info.label)}><Info size={18} aria-hidden="true" /></button>}
      </div>
      <h1>{t(title)}</h1>
      {subtitle && <p>{t(subtitle)}</p>}
    </header>
  );
}

// Sub-page header: back to the hub + centred title.
export function SubHeader({ title, back = "/mon-logement" }: { title: string; back?: string }) {
  const t = useT();
  return (
    <header className="screen-header mh-header">
      <Link className="back-button" href={back} aria-label={t("Retour")}><ArrowLeft size={22} strokeWidth={2.4} /></Link>
      <p>{t(title)}</p>
    </header>
  );
}

export function Notice({ tone = "sand", children }: { tone?: "sand" | "teal" | "blue"; children: ReactNode }) {
  return <p className={`mh-notice tone-${tone}`}><Info size={16} aria-hidden="true" /><span>{children}</span></p>;
}

export type Step = { title: string; text: string; state: "done" | "current" | "todo" | "locked"; aside?: ReactNode };

// Vertical progress: done (check), current (navy number), todo (grey number), locked (padlock).
export function Timeline({ steps, label }: { steps: Step[]; label: string }) {
  return (
    <ol className="mh-timeline" aria-label={label}>
      {steps.map((step, index) => (
        <li key={step.title} className={`is-${step.state}`} aria-current={step.state === "current" ? "step" : undefined}>
          <span className="mh-step-marker" aria-hidden="true">
            {step.state === "done" ? <Check size={15} strokeWidth={3} /> : step.state === "locked" ? <Lock size={14} /> : index + 1}
          </span>
          <span className="mh-step-copy"><strong>{step.title}</strong><small>{step.text}</small></span>
          {step.aside}
        </li>
      ))}
    </ol>
  );
}

// Loading / signed-out / error states shared by every "Mon logement" screen.
export function HousingGate({ state, retry, children }: { state: HousingState; retry: () => void; children: (data: MyHousing) => ReactNode }) {
  const t = useT();
  if (state.status === "loading") {
    return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />{t("Chargement de votre logement…")}</p>;
  }
  if (state.status === "anonymous") {
    return (
      <div className="empty-state">
        <p>{t("Connectez-vous pour retrouver vos visites, options et dossiers de location.")}</p>
        <Link href="/auth" className="secondary-button">{t("Se connecter")}</Link>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="empty-state">
        <p>{t("Impossible de charger votre logement pour le moment.")}</p>
        <button type="button" className="secondary-button" onClick={retry}>{t("Réessayer")}</button>
      </div>
    );
  }
  return <>{children(state.data)}</>;
}
