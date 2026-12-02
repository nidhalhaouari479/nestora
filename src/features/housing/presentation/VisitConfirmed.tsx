"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2 } from "lucide-react";
import { loadMyHousing, type MyVisit } from "../application/my-housing";
import { VisitAppointment } from "./VisitAppointment";

type State = { status: "loading" } | { status: "anonymous" } | { status: "missing" } | { status: "error" } | { status: "ready"; visit: MyVisit };

// P24 — confirmed visit: date, time, address, Maps and calendar.
export function VisitConfirmed({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    loadMyHousing()
      .then((data) => {
        if (cancelled) return;
        if (!data) return setState({ status: "anonymous" });
        const visit = data.visits.find((item) => item.id === id);
        setState(visit ? { status: "ready", visit } : { status: "missing" });
      })
      .catch(() => { if (!cancelled) setState({ status: "error" }); });
    return () => { cancelled = true; };
  }, [id]);

  if (state.status === "loading") return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />Chargement de ta visite…</p>;
  if (state.status === "anonymous") return <div className="empty-state"><p>Connecte-toi pour voir ta visite.</p><Link href="/auth" className="secondary-button">Se connecter</Link></div>;
  if (state.status !== "ready") return <div className="empty-state"><p>{state.status === "missing" ? "Cette visite est introuvable." : "Impossible de charger ta visite."}</p><Link href="/mon-logement" className="secondary-button">Ouvrir Mon logement</Link></div>;

  const { visit } = state;
  const photo = visit.listing.photo;
  if (visit.status !== "confirmed" && visit.status !== "completed" || !visit.confirmed_date) {
    return (
      <div className="empty-state">
        <p>Ta visite n’est pas encore confirmée. Notre équipe choisit la date finale parmi tes disponibilités.</p>
        <Link href="/mon-logement" className="secondary-button">Ouvrir Mon logement</Link>
      </div>
    );
  }

  return (
    <>
      <div className="hold-hero tall" style={{ backgroundImage: `url('${photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: photo?.position }}>
        <span className="hero-verified"><Check size={14} strokeWidth={3} aria-hidden="true" />{visit.listing.title}</span>
      </div>

      <div className="hold-intro">
        <h1>{visit.status === "completed" ? "Ta visite a eu lieu." : "Ton rendez-vous est confirmé."}</h1>
        <p>Découvre le logement, pose tes questions et décide à ton rythme.</p>
      </div>

      <VisitAppointment visit={visit} />
    </>
  );
}
