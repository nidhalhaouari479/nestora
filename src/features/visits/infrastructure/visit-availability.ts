import { getSupabaseServerClient } from "@/shared/infrastructure/supabase/server-client";
import { VISIT_SLOTS, isSlotPast, upcomingVisitDays, type AvailableSlots, type VisitClock } from "../application/visit-dates";

const pad = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

// Free slots for the next 7 days: free in the AlmaDwell calendar AND in the client's calendar
// (visit_available_slots). Without Supabase (demo) every future slot is offered.
export async function getAvailableSlots(listingId: string, clock: VisitClock): Promise<AvailableSlots> {
  const supabase = listingId.startsWith("demo-") ? null : getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("visit_available_slots", { p_listing_id: listingId } as never);
    if (!error) {
      const slots: AvailableSlots = {};
      for (const row of (data ?? []) as { day: string; hour: number }[]) {
        (slots[row.day] ??= []).push(`${pad(row.hour)}-${pad(row.hour + 1)}`);
      }
      return slots;
    }
    console.error(`[visits] visit_available_slots failed: ${error.message}`);
  }

  const slots: AvailableSlots = {};
  for (const day of upcomingVisitDays(clock.today)) {
    const free = VISIT_SLOTS.filter((slot) => !isSlotPast(day.iso, slot.id, clock)).map((slot) => slot.id);
    if (free.length > 0) slots[day.iso] = free;
  }
  return slots;
}
