"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Same statuses as the database rule: one active visit request per student and listing.
const ACTIVE_STATUSES = ["requested", "slot_confirmation", "confirmed"];

// "checking" until known; "none" for visitors without a session or demo listings.
export type ActiveVisitState = "checking" | "none" | "requested";

export function useActiveVisit(listingId: string): ActiveVisitState {
  const isDemo = listingId.startsWith("demo-");
  const [state, setState] = useState<ActiveVisitState>(isDemo ? "none" : "checking");

  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          if (!cancelled) setState("none");
          return;
        }
        const { count } = await supabase.from("visit_requests").select("id", { count: "exact", head: true })
          .eq("listing_id", listingId).eq("student_id", session.user.id).in("status", ACTIVE_STATUSES);
        if (!cancelled) setState(count ? "requested" : "none");
      } catch {
        // The database still refuses a duplicate request; the button just stays usable.
        if (!cancelled) setState("none");
      }
    })();
    return () => { cancelled = true; };
  }, [listingId, isDemo]);

  return state;
}
