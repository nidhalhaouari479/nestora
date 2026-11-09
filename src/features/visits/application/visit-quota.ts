"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// 3 free visits per student (student_visit_quota). Cancelled before the appointment: not counted.
// Done without renting the house: counted. Beyond that, each request costs the visit fee.
export type VisitQuota = { free_total: number; free_used: number; free_left: number; visit_fee_tnd: number };

// null while loading or when the database function is not available yet.
export function useVisitQuota(refreshKey = 0) {
  const [quota, setQuota] = useState<VisitQuota | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await getSupabaseBrowserClient().rpc("student_visit_quota");
        if (alive && !error && data) setQuota(data as VisitQuota);
      } catch {
        // Quota is informative; the database still sets the fee.
      }
    })();
    return () => { alive = false; };
  }, [refreshKey]);
  return quota;
}
