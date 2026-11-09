import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { Notice } from "./HousingParts";

type Props = { title: string; text: string; cardTitle: string; cardText: string; icon: ReactNode; stats: string[]; note: string };

// M09 — section visible before move-in but not usable yet.
export function LockedSection({ title, text, cardTitle, cardText, icon, stats, note }: Props) {
  return (
    <div className="mh-locked">
      <span className="mh-locked-icon" aria-hidden="true"><Lock size={34} /></span>
      <p className="eyebrow">Visible, mais encore verrouillé</p>
      <h1>{title}</h1>
      <p className="mh-lead">{text}</p>
      <section className="mh-card mh-locked-card" aria-label={cardTitle}>
        <div className="mh-locked-head">
          <span className="mh-history-icon" aria-hidden="true">{icon}</span>
          <span className="mh-history-copy"><strong>{cardTitle}</strong><small>{cardText}</small></span>
          <Lock size={18} aria-hidden="true" />
        </div>
        <div className="mh-locked-stats">
          {stats.map((stat) => <p key={stat}><strong aria-hidden="true">—</strong><small>{stat}</small></p>)}
        </div>
      </section>
      <Notice tone="teal">{note}</Notice>
    </div>
  );
}
