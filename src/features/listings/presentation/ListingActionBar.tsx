"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { useT } from "@/shared/i18n/client";
import { STUDENT_HOLDS_LIMIT, clockOffset, formatDeadline, getHoldOverview } from "@/features/holds/application/holds";
import { SlotsFullDialog } from "@/features/holds/presentation/SlotsFullDialog";
import { StudentLimitDialog } from "@/features/holds/presentation/StudentLimitDialog";
import { VisitRequestButton } from "@/features/visits/presentation/VisitRequestButton";
import { HOLD_FROM_LISTING_KEY } from "@/features/holds/presentation/HoldBackButton";

type Notice = { text: string; link?: { href: string; label: string } };

// Sticky action bar of the Détail du logement: "Demander une visite" + "Option 24 h" (rules P14, the student's option,
// the student-limit dialog when they already have 3 active options, or P17 when the listing is full).
// disabled: the listing has no free place left ("Indisponible").
export function ListingActionBar({ listingId, slug, disabled = false }: { listingId: string; slug: string; disabled?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [full, setFull] = useState<{ nextExpiry: string | null; offset: number } | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  async function hold() {
    if (loading) return;
    setNotice(null);
    if (listingId.startsWith("demo-")) {
      setNotice({ text: t("L’option 24 h est disponible sur les logements publiés.") });
      return;
    }
    setLoading(true);
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      if (!data.session) {
        setNotice({ text: t("Créez votre compte pour poser une option 24 h."), link: { href: "/auth", label: t("Créer mon compte") } });
        return;
      }
      const overview = await getHoldOverview(listingId);
      if (!overview) {
        setNotice({ text: t("Ce logement n’est plus disponible.") });
        return;
      }
      const offset = clockOffset(overview.now);
      if (overview.my_hold_id) {
        router.push(`/options/${overview.my_hold_id}`);
        return;
      }
      if (overview.suspended_until) {
        setNotice({ text: t("Vos nouvelles options sont suspendues jusqu’à {date}. Vous pouvez toujours demander une visite.", { date: formatDeadline(overview.suspended_until, offset) }) });
        return;
      }
      const myLimit = overview.my_limit ?? STUDENT_HOLDS_LIMIT;
      if ((overview.my_active_count ?? 0) >= myLimit) {
        setLimit(myLimit);
        return;
      }
      if (overview.active_count >= overview.slots_total) {
        setFull({ nextExpiry: overview.next_expiry, offset });
        return;
      }
      // Lets the option page's back arrow return to this page instead of stacking it again.
      try { sessionStorage.setItem(HOLD_FROM_LISTING_KEY, slug); } catch { /* private mode */ }
      router.push(`/logements/${slug}/option`);
    } catch {
      setNotice({ text: t("Impossible de vérifier les options pour le moment. Réessayez.") });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="dc-pd-bar">
      {notice && (
        <p className="dc-pd-bar-notice" role="status">
          {notice.text} {notice.link && <Link href={notice.link.href}>{notice.link.label}</Link>}
        </p>
      )}
      <div className="dc-pd-bar-buttons">
        {disabled
          ? <button type="button" className="dc-pd-visit" disabled>{t("Demander une visite")}</button>
          : <VisitRequestButton listingId={listingId} slug={slug} label="Demander une visite" className="dc-pd-visit" />}
        <button type="button" className="dc-pd-hold" onClick={hold} disabled={loading || disabled}>
          {loading && <Loader2 className="spin-icon" size={16} aria-hidden="true" />}{t("Option 24 h")}
        </button>
      </div>
      {limit !== null && <StudentLimitDialog limit={limit} onClose={() => setLimit(null)} />}
      {full && <SlotsFullDialog nextExpiry={full.nextExpiry} offsetMs={full.offset} onClose={() => setFull(null)} />}
    </div>
  );
}
