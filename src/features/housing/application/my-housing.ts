import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { PROOF_BUCKET } from "@/features/holds/application/holds";

// Data behind the "Mon logement" tab, read with the student's own session (student_my_housing()).
// Fields marked "202612080021" only exist once that migration is applied: they are optional and every
// screen works without them.

type Photo = { url: string; position: string } | null;
type ListingRef = { slug: string; title: string; neighborhood: string; is_published: boolean; photo: Photo; city?: string; price_tnd?: number | null };

export type VisitSlot = { date: string; start: string; end: string };

export type VisitOutcome = "declined" | "thinking" | "booked";

// Booking made after the visit (by the student or recorded by the team): rental case + booking payment.
export type VisitBooking = {
  case_id: string;
  case_reference: string;
  case_status: MyCase["status"];
  payment: {
    reference: string;
    status: MyPayment["status"];
    review_status?: string | null;
    amount_tnd: number;
    expected_tnd?: number | null;
    payer_name?: string | null;
    proof_name?: string | null;
    submitted_at: string;
    reconciled_at: string | null;
  } | null;
};

export type MyVisit = {
  id: string;
  reference: string;
  status: "requested" | "slot_confirmation" | "confirmed" | "cancelled" | "completed";
  proposed_slots: VisitSlot[];
  confirmed_date: string | null;
  slot_start: string;
  slot_end: string;
  created_at: string;
  // 202612080021
  confirmed_at?: string | null;
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  cancelled_by_student?: boolean | null;
  alternative_slots?: VisitSlot[] | null;
  outcome?: VisitOutcome | null;
  outcome_at?: string | null;
  booking?: VisitBooking | null;
  listing: ListingRef & { city: string; maps_url: string | null; deposit_tnd?: number | null };
};

export type MyHold = {
  id: string;
  status: "active" | "released" | "expired" | "converted";
  expires_at: string;
  created_at: string;
  // 202612080021
  closed_at?: string | null;
  closed_reason?: string | null;
  listing: ListingRef;
};

export type MyCase = {
  id: string;
  reference: string;
  status: "open" | "payment_review" | "contract" | "move_in" | "closed" | "cancelled";
  is_complete: boolean;
  created_at: string;
  updated_at?: string;
  // 202612080021
  hold_id?: string | null;
  visit_id?: string | null;
  // Older databases (before 202611090002) do not return payments / price yet.
  payments?: MyPayment[];
  listing: (ListingRef & { price_tnd?: number }) | null;
};

export type MyPayment = {
  reference: string;
  kind: "initial" | "balance";
  status: "submitted" | "reconciled" | "rejected";
  amount_tnd: number;
  submitted_at: string;
  reconciled_at: string | null;
  // 202612080021
  review_status?: string | null;
  expected_tnd?: number | null;
  purpose?: string | null;
};

export type MyHousing = { visits: MyVisit[]; holds: MyHold[]; cases: MyCase[] };

export type Tone = "teal" | "sand" | "navy" | "muted";

export const VISIT_LABELS: Record<MyVisit["status"], { label: string; tone: Tone }> = {
  requested: { label: "En attente", tone: "sand" },
  slot_confirmation: { label: "En attente", tone: "sand" },
  confirmed: { label: "Confirmée", tone: "teal" },
  completed: { label: "Effectuée", tone: "navy" },
  cancelled: { label: "Annulée", tone: "muted" },
};

export const HOLD_LABELS: Record<MyHold["status"], { label: string; tone: Tone }> = {
  active: { label: "Option active", tone: "sand" },
  converted: { label: "Option confirmée", tone: "teal" },
  released: { label: "Option libérée", tone: "muted" },
  expired: { label: "Option expirée", tone: "muted" },
};

export const CASE_LABELS: Record<MyCase["status"], { label: string; tone: Tone }> = {
  open: { label: "Dossier ouvert", tone: "sand" },
  payment_review: { label: "Paiement en vérification", tone: "sand" },
  contract: { label: "Contrat en préparation", tone: "teal" },
  move_in: { label: "Emménagement", tone: "teal" },
  closed: { label: "Terminé", tone: "navy" },
  cancelled: { label: "Annulé", tone: "muted" },
};

// Status shown to the student: a case whose booking payment is verified is already « Contrat en préparation »,
// even before the team clicks « Valider la réservation » (same rule as the Emménagement journey).
export function caseDisplayStatus(item: Pick<MyCase, "status" | "payments">): MyCase["status"] {
  const depositVerified = (item.payments ?? []).some((payment) => payment.kind === "initial" && payment.status === "reconciled");
  return (item.status === "open" || item.status === "payment_review") && depositVerified ? "contract" : item.status;
}

export function isActiveVisit(status: MyVisit["status"]) {
  return status === "requested" || status === "slot_confirmation" || status === "confirmed";
}

// What the history shows for a visit that is no longer active (prototype « Historique · 4 issues »).
//   reserved   : booking validated (case past the payment check)      → « Réservation confirmée »
//   verifying  : booking sent, payment being checked                   → « Réservation en vérification »
//   search     : the student does not want this house                  → « Recherche poursuivie »
//   interested : visit done, no booking yet (the student can book)     → « Aucune réservation confirmée »
//   cancelled  : visit cancelled                                       → « Date initialement prévue »
export type VisitHistoryKind = "reserved" | "verifying" | "search" | "interested" | "cancelled";

export function visitHistoryKind(visit: MyVisit): VisitHistoryKind {
  if (visit.status === "cancelled") return "cancelled";
  if (visit.outcome === "declined") return "search";
  if (visit.outcome === "booked" || visit.booking) {
    const status = visit.booking?.case_status;
    if (status === "cancelled") return "search";
    if (status && status !== "open" && status !== "payment_review") return "reserved";
    return "verifying";
  }
  return "interested";
}

export const HISTORY_LABELS: Record<VisitHistoryKind, string> = {
  reserved: "Réservation confirmée",
  search: "Recherche poursuivie",
  interested: "Aucune réservation confirmée",
  verifying: "Réservation en vérification",
  cancelled: "Date initialement prévue",
};

// The student can still book (or decline) this house after the visit.
export function canBookAfterVisit(visit: MyVisit) {
  return visit.status === "completed" && visitHistoryKind(visit) === "interested" && visit.listing.is_published;
}

// Booking deposit after a visit: 30 % of the rent, rounded up (same rule as the database).
export function bookingDeposit(visit: MyVisit) {
  if (visit.listing.deposit_tnd) return visit.listing.deposit_tnd;
  const price = visit.listing.price_tnd;
  return price && price > 0 ? Math.ceil(price * 0.3) : null;
}

// Timestamp (ms) of a visit's appointment in Tunis time (UTC+1 all year), or null.
export function visitTime(visit: Pick<MyVisit, "confirmed_date" | "slot_start">) {
  if (!visit.confirmed_date) return null;
  return Date.parse(`${visit.confirmed_date}T${visit.slot_start || "10:00"}:00+01:00`);
}

export function slotTime(slot: VisitSlot) {
  return Date.parse(`${slot.date}T${slot.start}:00+01:00`);
}

// Date shown for a past visit: the appointment, else the first proposed day.
export function visitDisplayTime(visit: MyVisit) {
  return visitTime(visit) ?? (visit.proposed_slots[0] ? slotTime(visit.proposed_slots[0]) : Date.parse(visit.created_at));
}

// "sam. 17 oct. à 14:30" in Tunis time.
export function formatDateTime(iso: string, locale = "fr-FR") {
  return new Intl.DateTimeFormat(locale, { timeZone: "Africa/Tunis", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

// Supabase error → message for the student; "missing" when the RPC does not exist yet (migration not applied).
function rpcError(error: { code?: string; message: string }) {
  if (error.code === "PGRST202" || error.code === "42883" || error.message.includes("Could not find the function")) return new Error("missing");
  if (error.message === "identity_required") return new Error("identity_required");
  return new Error(error.message);
}

export function isMissingFeature(error: unknown) {
  return error instanceof Error && error.message === "missing";
}

// null = not signed in.
export async function loadMyHousing(): Promise<MyHousing | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  // Apply expired options first so statuses are current.
  await supabase.rpc("holds_settle").then(() => undefined, () => undefined);
  const { data, error } = await supabase.rpc("student_my_housing");
  if (error) throw new Error(error.message);
  return data as MyHousing;
}

export async function cancelMyVisit(id: string) {
  const { error } = await getSupabaseBrowserClient().rpc("student_cancel_visit", { p_id: id } as never);
  if (error) throw new Error(error.message);
}

// The student picks one of the two slots proposed by the team: the visit is confirmed.
export async function chooseVisitAlternative(id: string, slot: VisitSlot) {
  const { error } = await getSupabaseBrowserClient().rpc("student_choose_visit_alternative", { p_id: id, p_date: slot.date, p_start: slot.start } as never);
  if (error) throw rpcError(error);
}

// « Je ne souhaite plus réserver » after a completed visit.
export async function declineVisitBooking(id: string) {
  const { error } = await getSupabaseBrowserClient().rpc("student_decline_visit_booking", { p_id: id } as never);
  if (error) throw rpcError(error);
}

// Booking after a visit: upload the transfer receipt in the student's own folder, then create the
// rental case + booking payment (checked by the team in « Paiements de réservation »).
export async function bookAfterVisit(visitId: string, payerName: string, amount: number, proof: File) {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("not_authenticated");
  const extension = (proof.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${session.user.id}/visit-${visitId}-${Date.now()}.${extension}`;
  const upload = await supabase.storage.from(PROOF_BUCKET).upload(path, proof, { contentType: proof.type, upsert: false });
  if (upload.error) throw new Error("upload");
  const { data, error } = await supabase.rpc("student_book_after_visit", { p_id: visitId, p_payer_name: payerName, p_amount: amount, p_proof_path: path } as never);
  if (error) {
    await supabase.storage.from(PROOF_BUCKET).remove([path]).then(() => undefined, () => undefined);
    throw rpcError(error);
  }
  return data as { case_id: string; case_reference: string; payment_reference: string };
}
