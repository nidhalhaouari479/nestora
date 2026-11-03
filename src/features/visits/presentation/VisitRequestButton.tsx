"use client";

import Link from "next/link";
import { useActiveVisit } from "../application/active-visit";

// "Request a visit" CTA, disabled once the student already has an active request for this listing.
export function VisitRequestButton({ listingId, slug, label = "Demander une visite" }: { listingId: string; slug: string; label?: string }) {
  const state = useActiveVisit(listingId);
  if (state === "requested") {
    return <button type="button" className="secondary-button" disabled>Visite déjà demandée</button>;
  }
  return <Link href={`/logements/${slug}/visite`} className="secondary-button" aria-disabled={state === "checking"}>{label}</Link>;
}
