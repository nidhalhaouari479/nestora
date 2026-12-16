"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useT } from "@/shared/i18n/client";

// Set by the listing page right before it opens « Option 24 h ».
export const HOLD_FROM_LISTING_KEY = "almadwell:hold-from-listing";

// Back arrow of « Option 24 h »: returns to the listing page through the history (so the listing's own back
// arrow then goes where the student came from), or replaces this page with the listing when opened directly.
export function HoldBackButton({ slug }: { slug: string }) {
  const t = useT();
  const router = useRouter();

  function goBack() {
    let fromListing = false;
    try { fromListing = sessionStorage.getItem(HOLD_FROM_LISTING_KEY) === slug; } catch { /* private mode */ }
    if (fromListing && window.history.length > 1) router.back();
    else router.replace(`/logements/${slug}`);
  }

  return (
    <button type="button" className="hz-round" onClick={goBack} aria-label={t("Retour")}>
      <ChevronLeft size={21} aria-hidden="true" />
    </button>
  );
}
