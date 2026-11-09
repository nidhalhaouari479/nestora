import { getSupabaseServerClient } from "@/shared/infrastructure/supabase/server-client";
import type { VisitActivity } from "../application/visit-dates";

// Real visit requests for this listing over the next 7 days (listing_visit_activity):
// ISO date → hour → confirmed / pending counts. Demo listings have no requests.
export async function getVisitActivity(listingId: string): Promise<VisitActivity> {
  const supabase = listingId.startsWith("demo-") ? null : getSupabaseServerClient();
  const activity: VisitActivity = {};
  if (!supabase) return activity;

  const { data, error } = await supabase.rpc("listing_visit_activity", { p_listing_id: listingId } as never);
  if (error) {
    console.error(`[visits] listing_visit_activity failed: ${error.message}`);
    return activity;
  }
  for (const row of (data ?? []) as { day: string; hour: number; confirmed: number; pending: number }[]) {
    (activity[row.day] ??= {})[row.hour] = { confirmed: row.confirmed, pending: row.pending };
  }
  return activity;
}
