"use client";

import type { ReactNode } from "react";
import { usePhotoUrl } from "../application/verification";

const SIZE = 92;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Avatar (photo or initial) with a blue ring showing how much of the profile is verified.
// The ring disappears once every step is done.
export function ProgressAvatar({ initial, photoPath, done, total }: { initial: ReactNode; photoPath: string | null; done: number; total: number }) {
  const url = usePhotoUrl(photoPath);
  const ratio = total > 0 ? Math.min(done / total, 1) : 1;
  const complete = ratio >= 1;
  return (
    <span className={`pf-avatar-wrap${complete ? " is-complete" : ""}`}
      role="img" aria-label={complete ? "Profil complet" : `Profil complété à ${Math.round(ratio * 100)} %`}>
      {!complete && (
        <svg className="pf-ring" width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
          <circle className="pf-ring-track" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} strokeWidth={STROKE} />
          <circle className="pf-ring-value" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} strokeWidth={STROKE}
            strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(ratio, 0.04))} />
        </svg>
      )}
      <span className="pf-avatar" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
        {url ? <img src={url} alt="" /> : initial}
      </span>
    </span>
  );
}
