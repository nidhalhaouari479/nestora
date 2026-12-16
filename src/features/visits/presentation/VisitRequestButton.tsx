"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/client";
import { useActiveVisit } from "../application/active-visit";

// Visit request CTA, disabled once the student already has an active request for this listing.
export function VisitRequestButton({ listingId, slug, label = "Demander une visite", className = "hz-action outline" }: {
  listingId: string; slug: string; label?: string; className?: string;
}) {
  const t = useT();
  const state = useActiveVisit(listingId);
  if (state === "requested") {
    return <button type="button" className={className} disabled>{t("Visite déjà demandée")}</button>;
  }
  return <Link href={`/logements/${slug}/visite`} className={className} aria-disabled={state === "checking"}>{t(label)}</Link>;
}
