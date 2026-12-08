import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import type { MoveDossier, MoveDocument, MoveInRecord, MovePayment } from "../domain/journey";

// Move-in journey data, read and changed with the student's own session (RPCs of migration 202612080030).
// Before that migration, the dossiers are rebuilt from student_my_housing() (no lease / move-in details).

export const PROOF_BUCKET = "payment-proofs";
export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;

export type MoveInData = { dossiers: MoveDossier[]; available: boolean };

type ErrorLike = { code?: string; message?: string } | null;

// Missing RPC / column: the migration has not been applied yet.
export function isMissingFeature(error: ErrorLike) {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || error.code === "42703" || /Could not find the function/i.test(error.message ?? "");
}

type HousingCase = {
  id: string; reference: string; status: MoveDossier["case_status"]; created_at: string;
  payments?: MovePayment[];
  listing: { slug: string; title: string; neighborhood: string; price_tnd?: number; photo: { url: string; position: string } | null } | null;
};

function emptyRecord(record: Partial<MoveInRecord>): MoveInRecord {
  return {
    contract_version: 0, contract_shared_at: null, contract_document: null, contract_decision: null, contract_decision_version: null,
    contract_decision_at: null, contract_change_request: null, contract_approved_at: null, correction_message: null, correction_at: null,
    arrival_proposed_at: null, appointment_date: null, appointment_time: null, place: null, arrival_decision: null, arrival_decision_at: null,
    arrival_alternative: null, arrival_note: null, confirmed_at: null, student_keys_received_at: null, completed_at: null, keys_count: null,
    ...record,
    condition_items: Array.isArray(record.condition_items) ? record.condition_items : [],
    equipment_items: Array.isArray(record.equipment_items) ? record.equipment_items : [],
  };
}

function normalize(dossier: MoveDossier): MoveDossier {
  const lease = dossier.lease;
  return {
    ...dossier,
    payments: (dossier.payments ?? []).map((payment) => ({ ...payment, amount_tnd: Number(payment.amount_tnd) })),
    lease: lease ? {
      ...lease,
      monthly_rent_tnd: Number(lease.monthly_rent_tnd),
      initial_paid_tnd: Number(lease.initial_paid_tnd ?? 0),
      balance_due_tnd: Number(lease.balance_due_tnd ?? 0),
      move_in: lease.move_in ? emptyRecord(lease.move_in) : null,
    } : null,
  };
}

// null = not signed in.
export async function loadMoveIn(): Promise<MoveInData | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase.rpc("student_move_in");
  if (!error) return { dossiers: ((data ?? []) as MoveDossier[]).map(normalize), available: true };
  if (!isMissingFeature(error)) throw new Error(error.message);

  const housing = await supabase.rpc("student_my_housing");
  if (housing.error) throw new Error(housing.error.message);
  const cases = ((housing.data as { cases?: HousingCase[] } | null)?.cases ?? []).filter((item) => item.status !== "cancelled");
  return {
    available: false,
    dossiers: cases.map((item) => normalize({
      case_id: item.id, case_reference: item.reference, case_status: item.status, created_at: item.created_at,
      listing: item.listing ? { ...item.listing, city: null } : null,
      payments: item.payments ?? [], lease: null, fallback: true,
    })),
  };
}

async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await getSupabaseBrowserClient().rpc(name, args as never);
  if (error) {
    if (isMissingFeature(error)) throw new Error("Cette action sera bientôt disponible.");
    throw new Error(error.message);
  }
  return data;
}

export function decideContract(leaseId: string, decision: "accepted" | "changes", message?: string) {
  return call("student_contract_decision", { p_lease: leaseId, p_decision: decision, p_message: message ?? null });
}

export function decideArrival(leaseId: string, decision: "accepted" | "rejected", alternative?: string, note?: string) {
  return call("student_arrival_decision", { p_lease: leaseId, p_decision: decision, p_alternative: alternative || null, p_note: note || null });
}

export function confirmKeys(leaseId: string) {
  return call("student_confirm_keys", { p_lease: leaseId });
}

export async function submitBalance(leaseId: string, payerName: string, amount: number, proof: File) {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connectez-vous pour continuer.");
  const extension = (proof.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${session.user.id}/balance-${leaseId}-${Date.now()}.${extension}`;
  const upload = await supabase.storage.from(PROOF_BUCKET).upload(path, proof, { contentType: proof.type, upsert: false });
  if (upload.error) throw new Error("Impossible d’envoyer le justificatif. Réessayez.");
  return call("student_submit_balance", { p_lease: leaseId, p_payer_name: payerName, p_amount: amount, p_proof_path: path }) as Promise<{ payment_reference: string }>;
}

// Opens a private file (signed link valid 1 h).
export async function documentUrl(doc: MoveDocument): Promise<string | null> {
  if (doc.href) return doc.href;
  if (!doc.bucket || !doc.path) return null;
  const { data, error } = await getSupabaseBrowserClient().storage.from(doc.bucket).createSignedUrl(doc.path, 3600);
  return error ? null : data.signedUrl;
}
