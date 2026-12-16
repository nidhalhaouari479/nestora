"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import type { Listing } from "../domain/listing";
import { currentPrice } from "./listing-format";

// Partner faculty price (migration 202612150001_student_partner_prices.sql). Once the student's faculty is
// verified and partner, every house shows its new rent (gold) next to the base rent. The discount per house
// is computed by the database exactly like on the lease, and only applies to the first N months.

export type PartnerOffer = {
  universityId: string;
  universityName: string;
  discountPct: number;
  discountMonths: number;
  discounts: Record<string, number>; // listing id → discount in TND
};

type OfferRow = {
  university_id: string; university_name: string | null; discount_pct: number | string; discount_months: number;
  discounts: Record<string, number | string> | null;
};

const TTL_MS = 60_000;
// Fired by the verification screens (invalidateVerificationBadge) when a step changes.
const VERIFICATION_CHANGED_EVENT = "nestora:verification-changed";
let cache: { at: number; value: Promise<PartnerOffer | null> } | null = null;

// null = signed out, faculty not verified / not partner, or migration not applied yet.
async function fetchOffer(): Promise<PartnerOffer | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.rpc("student_partner_offer");
  if (error || !data) return null;
  const row = data as OfferRow;
  return {
    universityId: row.university_id,
    universityName: row.university_name ?? "",
    discountPct: Number(row.discount_pct),
    discountMonths: Number(row.discount_months),
    discounts: Object.fromEntries(Object.entries(row.discounts ?? {}).map(([id, amount]) => [id, Number(amount)])),
  };
}

export function loadPartnerOffer() {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    cache = { at: Date.now(), value: fetchOffer().catch(() => null) };
  }
  return cache.value;
}

export function usePartnerOffer() {
  const [offer, setOffer] = useState<PartnerOffer | null>(null);
  useEffect(() => {
    let alive = true;
    const update = () => loadPartnerOffer().then((value) => { if (alive) setOffer(value); });
    const reset = () => { cache = null; update(); };
    update();
    window.addEventListener(VERIFICATION_CHANGED_EVENT, reset);
    return () => {
      alive = false;
      window.removeEventListener(VERIFICATION_CHANGED_EVENT, reset);
    };
  }, []);
  return offer;
}

// New rent of a house for this student; null when no partner discount applies to it.
export function partnerPrice(offer: PartnerOffer | null, listing: Pick<Listing, "id" | "priceTnd" | "salePriceTnd">) {
  const discount = offer?.discounts[listing.id] ?? 0;
  if (!offer || discount <= 0) return null;
  const base = currentPrice(listing);
  return { base, price: base - discount, discount, pct: offer.discountPct, months: offer.discountMonths, faculty: offer.universityName };
}
