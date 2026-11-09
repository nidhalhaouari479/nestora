"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Info, Loader2, Lock } from "lucide-react";
import type { HousingState } from "../application/use-my-housing";
import type { MyHousing, Tone } from "../application/my-housing";

type Photo = { url: string; position: string } | null | undefined;

export function Pill({ label, tone }: { label: string; tone: Tone | "blue" }) {
  return <span className={`housing-pill tone-${tone}`}>{label}</span>;
}

export function Thumb({ photo, title, size = "md" }: { photo: Photo; title: string; size?: "md" | "lg" }) {
  return (
    <span className={`mh-thumb mh-thumb-${size}`} role="img" aria-label={title}
      style={{ backgroundImage: `url('${photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: photo?.position }} />
  );
}

// Sub-page header: back to the hub + centred title.
export function SubHeader({ title, back = "/mon-logement" }: { title: string; back?: string }) {
  return (
    <header className="screen-header mh-header">
      <Link className="back-button" href={back} aria-label="Retour"><ArrowLeft size={22} strokeWidth={2.4} /></Link>
      <p>{title}</p>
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
  if (state.status === "loading") {
    return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />Chargement de ton logement…</p>;
  }
  if (state.status === "anonymous") {
    return (
      <div className="empty-state">
        <p>Connecte-toi pour retrouver tes visites, options et dossiers de location.</p>
        <Link href="/auth" className="secondary-button">Se connecter</Link>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="empty-state">
        <p>Impossible de charger ton logement pour le moment.</p>
        <button type="button" className="secondary-button" onClick={retry}>Réessayer</button>
      </div>
    );
  }
  return <>{children(state.data)}</>;
}
