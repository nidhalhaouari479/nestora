"use client";

import Link from "next/link";
import { ChevronRight, Clock3, House } from "lucide-react";
import { STUDENT_HOLDS_LIMIT, formatDeadline, useRemaining } from "@/features/holds/application/holds";
import { HOLD_LABELS, formatDateTime, type MyHold } from "../application/my-housing";
import { activeHolds, useMyHousing } from "../application/use-my-housing";
import { HousingGate, Notice, Pill, Thumb } from "./HousingParts";

function hhmm(ms: number) {
  const minutes = Math.ceil(ms / 60_000);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function ActiveHold({ hold, total }: { hold: MyHold; total: number }) {
  const remaining = useRemaining(hold.expires_at, 0, 30_000);
  return (
    <article className="mh-card">
      <div className="mh-card-head">
        <Thumb photo={hold.listing.photo} title={hold.listing.title} size="lg" />
        <div>
          <Pill label="Active" tone="teal" />
          <strong>{hold.listing.title}</strong>
          <span>{total} option{total > 1 ? "s" : ""} active{total > 1 ? "s" : ""}{hold.listing.neighborhood ? ` · ${hold.listing.neighborhood}` : ""}</span>
        </div>
      </div>
      <div className="mh-split">
        <p><small>Expiration exacte</small><strong>{formatDeadline(hold.expires_at, 0).replace(/^./, (c) => c.toUpperCase())}</strong></p>
        <p className="is-right"><small>Temps restant</small><strong className="mh-countdown">{hhmm(remaining)}</strong></p>
      </div>
      <Link href={`/options/${hold.id}`} className="primary-button mh-cta">Ouvrir mon option</Link>
    </article>
  );
}

function History({ holds }: { holds: MyHold[] }) {
  return (
    <ul className="mh-history">
      {holds.map((hold) => {
        const status = HOLD_LABELS[hold.status];
        const expired = hold.status === "expired";
        return (
          <li key={hold.id}>
            <Link href={`/options/${hold.id}`} className="mh-history-row">
              <span className={`mh-history-icon${expired ? " is-alert" : ""}`} aria-hidden="true">{expired ? <Clock3 size={20} /> : <House size={20} />}</span>
              <span className="mh-history-copy">
                <strong>{hold.listing.title}</strong>
                <small>{status.label} · posée le {formatDateTime(hold.created_at)}</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function MyOptions() {
  const { state, retry } = useMyHousing();
  return (
    <HousingGate state={state} retry={retry}>
      {({ holds }) => {
        const live = activeHolds(holds).sort((a, b) => a.expires_at.localeCompare(b.expires_at));
        const past = holds.filter((hold) => !live.includes(hold));
        return (
          <>
            <div className="mh-title-row">
              <div>
                <p className="eyebrow">{live.length} option{live.length > 1 ? "s" : ""} active{live.length > 1 ? "s" : ""} sur {STUDENT_HOLDS_LIMIT}</p>
                <h1>Tes options en un coup d’œil</h1>
              </div>
              {live[0] && <LeftBadge expiresAt={live[0].expires_at} />}
            </div>

            {live.length === 0 ? (
              <section className="mh-card mh-card-empty">
                <p>Aucune option active. Une option bloque un logement 24 h pour toi, le temps de te décider.</p>
                <Link href="/explore" className="secondary-button">Explorer les logements</Link>
              </section>
            ) : (
              <div className="mh-stack">{live.map((hold) => <ActiveHold key={hold.id} hold={hold} total={live.length} />)}</div>
            )}

            {past.length > 0 && (
              <section aria-labelledby="mh-history-title">
                <h2 id="mh-history-title" className="mh-section-title">Historique récent</h2>
                <History holds={past} />
              </section>
            )}

            <Notice tone="sand">Confirme ou libère ton option au plus tard 3 h avant son expiration. Sinon, les nouvelles options seront suspendues pendant 48 h.</Notice>
          </>
        );
      }}
    </HousingGate>
  );
}

function LeftBadge({ expiresAt }: { expiresAt: string }) {
  const remaining = useRemaining(expiresAt, 0, 30_000);
  const minutes = Math.ceil(remaining / 60_000);
  return <span className="mh-badge tone-sand">{Math.floor(minutes / 60)} h {String(minutes % 60).padStart(2, "0")} restantes</span>;
}
