import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// "Mon loyer": monthly rent of the student's active lease, read with the student's own session
// (student_rent_overview(), migration 202612080041_student_rent.sql). A student démarche (proof sent,
// cash ready, delay request) never confirms a payment: only the AlmaDwell team validates.

export const PROOF_BUCKET = "payment-proofs";
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

type Photo = { url: string; position: string } | null;
export type Collector = "delegated" | "direct";
export type PayMethod = "bank" | "cash";

export type RentLease = {
  id: string;
  reference: string;
  monthly_rent_tnd: number;
  rent_due_day: number;
  start_date: string;
  end_date: string;
  collected_by: Collector;
  bank: { name: string; rib: string };
  listing: { slug: string; title: string; neighborhood: string | null; city: string | null; photo: Photo } | null;
};

export type RentSubmission = {
  id: string;
  reference: string;
  method: PayMethod;
  status: "ready" | "submitted" | "validated" | "correction";
  payer_name: string | null;
  amount_tnd: number | null;
  paid_on: string | null;
  proof_path: string | null;
  proof_name: string | null;
  submitted_at: string | null;
  correction_note: string | null;
  collector_declared_at: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type RentDelay = {
  id: string;
  kind: "request" | "report";
  status: "pending" | "approved" | "rejected" | "reported";
  requested_date: string | null;
  original_due_date: string;
  reason: string;
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
};

type RentPaymentRow = { amount_tnd: number; paid_on: string; kind: "verified" | "reported"; verified_at: string | null; created_at: string };

type RentLineRow = {
  id: string;
  month: string;
  due_date: string;
  rent_tnd: number;
  paid_tnd: number;
  payments: RentPaymentRow[];
  submissions: RentSubmission[];
  delay: RentDelay | null;
};

export type RentOverview = { today: string; lease: RentLease | null; lines: RentLineRow[] };

export type RentState = "due" | "ready" | "checking" | "paid" | "correction";

export type RentDocument = {
  key: string;
  kind: "proof" | "official";
  title: string;
  fileName: string | null;
  path: string | null;
  lineMonth: string;
};

export type RentLine = {
  key: string;
  id: string | null;
  month: string; // YYYY-MM-01
  due: string;
  effectiveDue: string;
  rent: number;
  paid: number;
  amount: number; // still to pay
  state: RentState;
  method: PayMethod | null;
  paidDate: string | null;
  submission: RentSubmission | null;
  correctionNote: string | null;
  delay: RentDelay | null;
  documents: RentDocument[];
};

export type RentView = { today: string; lease: RentLease; current: RentLine; history: RentLine[]; all: RentLine[] };

// ---------------------------------------------------------------------------
// Dates (ISO, no time zone shift)
// ---------------------------------------------------------------------------
const toDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(iso: string, days: number) {
  const date = toDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

export function addMonths(monthIso: string, months: number) {
  const date = toDate(`${monthIso.slice(0, 7)}-01`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return toIso(date);
}

export function daysBetween(from: string, to: string) {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}

function dueOf(month: string, day: number) {
  const date = toDate(month);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return `${month.slice(0, 8)}${String(Math.min(Math.max(day || 5, 1), last)).padStart(2, "0")}`;
}

export function formatDate(iso: string | null | undefined, locale: string, style: "long" | "short" = "long") {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(locale, style === "long"
    ? { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }
    : { day: "numeric", month: "long", timeZone: "UTC" }).format(toDate(iso));
}

export function formatMonth(iso: string, locale: string) {
  const label = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(toDate(iso));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatAmount(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value);
}

// ---------------------------------------------------------------------------
// Derived view
// ---------------------------------------------------------------------------
function documentsOf(row: { month: string; submissions: RentSubmission[] }, paid: boolean): RentDocument[] {
  const docs: RentDocument[] = row.submissions
    .filter((item) => item.proof_path && item.status !== "ready")
    .map((item) => ({
      key: item.id,
      kind: "proof",
      title: item.method === "cash" ? "Reçu de paiement en espèces" : "Justificatif de virement",
      fileName: item.proof_name,
      path: item.proof_path,
      lineMonth: row.month,
    }));
  if (paid) docs.push({ key: `official-${row.month}`, kind: "official", title: "Confirmation de paiement AlmaDwell", fileName: null, path: null, lineMonth: row.month });
  return docs;
}

function toLine(row: RentLineRow): RentLine {
  const rent = Number(row.rent_tnd);
  const paidAmount = Number(row.paid_tnd);
  const paid = paidAmount >= rent - 0.001;
  const submission = row.submissions[0] ?? null;
  let state: RentState = "due";
  if (paid) state = "paid";
  else if (submission?.status === "submitted") state = "checking";
  else if (submission?.status === "ready") state = "ready";
  else if (submission?.status === "correction") state = "correction";
  const lastPayment = row.payments[row.payments.length - 1];
  const due = row.due_date.slice(0, 10);
  return {
    key: row.id,
    id: row.id,
    month: row.month.slice(0, 10),
    due,
    effectiveDue: row.delay?.status === "approved" && row.delay.requested_date ? row.delay.requested_date : due,
    rent,
    paid: paidAmount,
    amount: Math.max(0, Math.round((rent - paidAmount) * 1000) / 1000),
    state,
    method: submission?.method ?? null,
    paidDate: submission?.paid_on ?? lastPayment?.paid_on ?? null,
    submission,
    correctionNote: state === "correction" ? submission?.correction_note ?? null : null,
    delay: row.delay,
    documents: documentsOf(row, paid),
  };
}

function virtualLine(lease: RentLease, month: string): RentLine {
  const due = dueOf(month, lease.rent_due_day);
  const rent = Number(lease.monthly_rent_tnd);
  return {
    key: `next-${month.slice(0, 7)}`, id: null, month, due, effectiveDue: due, rent, paid: 0, amount: rent, state: "due",
    method: null, paidDate: null, submission: null, correctionNote: null, delay: null, documents: [],
  };
}

// Current month: the oldest unpaid line (up to next month); otherwise this month's paid line;
// otherwise the month to come (not generated yet, created on the student's first action).
// The first month, paid at move-in, is never charged again.
export function buildView(data: RentOverview): RentView | null {
  const lease = data.lease;
  if (!lease) return null;
  const today = data.today.slice(0, 10);
  const all = data.lines.map(toLine).sort((a, b) => b.month.localeCompare(a.month));
  const thisMonth = `${today.slice(0, 7)}-01`;
  const nextMonth = addMonths(thisMonth, 1);
  const startMonth = `${lease.start_date.slice(0, 7)}-01`;
  const endMonth = `${lease.end_date.slice(0, 7)}-01`;

  let current = [...all].reverse().find((line) => line.state !== "paid" && line.month <= nextMonth) ?? null;
  if (!current) {
    const latest = all[0];
    if (latest && latest.month >= thisMonth) current = latest;
    else {
      const first = addMonths(startMonth, 1);
      const month = first > thisMonth ? first : thisMonth;
      if (month <= endMonth) current = virtualLine(lease, month);
      else current = latest ?? null;
    }
  }
  if (!current) current = virtualLine(lease, addMonths(startMonth, 1));
  const currentKey = current.key;
  return { today, lease, current, history: all.filter((line) => line.key !== currentKey), all };
}

// Due date shown once the month is paid: same day next month.
export function nextDue(line: RentLine, lease: RentLease) {
  return dueOf(addMonths(line.month, 1), lease.rent_due_day);
}

// ---------------------------------------------------------------------------
// Reads & writes
// ---------------------------------------------------------------------------
export class RentUnavailableError extends Error {}

function isMissingFunction(error: { code?: string; message?: string }) {
  return error.code === "PGRST202" || error.code === "42883" || error.code === "42P01" || /could not find the function/i.test(error.message ?? "");
}

async function currentUserId() {
  const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
  return session?.user.id ?? null;
}

// null = not signed in. Throws RentUnavailableError before the migration is applied.
export async function loadRentOverview(): Promise<RentOverview | null> {
  if (!(await currentUserId())) return null;
  const { data, error } = await getSupabaseBrowserClient().rpc("student_rent_overview");
  if (error) {
    if (isMissingFunction(error)) throw new RentUnavailableError(error.message);
    throw new Error(error.message);
  }
  return data as RentOverview;
}

// Error code from the RPC (e.g. "amount_mismatch"), or "unavailable" / "error".
export class RentActionError extends Error {
  constructor(public code: string, public detail?: string) {
    super(code);
  }
}

function actionError(error: { code?: string; message?: string; details?: string | null }) {
  if (isMissingFunction(error)) return new RentActionError("unavailable");
  return new RentActionError(error.message ?? "error", error.details ?? undefined);
}

export async function uploadRentProof(leaseId: string, month: string, file: File) {
  const userId = await currentUserId();
  if (!userId) throw new RentActionError("not_authenticated");
  const extension = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `${userId}/rent/${leaseId}-${month.slice(0, 7)}-${Date.now()}.${extension}`;
  const { error } = await getSupabaseBrowserClient().storage.from(PROOF_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new RentActionError("upload_failed");
  return path;
}

export async function submitRentPayment(input: {
  leaseId: string; month: string; method: PayMethod; payerName: string; amount: number; paidOn: string; file: File;
}) {
  const path = await uploadRentProof(input.leaseId, input.month, input.file);
  const { data, error } = await getSupabaseBrowserClient().rpc("student_submit_rent_payment", {
    p_lease: input.leaseId, p_month: input.month, p_method: input.method, p_payer_name: input.payerName || null,
    p_amount: input.amount, p_paid_on: input.paidOn, p_proof_path: path, p_proof_name: input.file.name.slice(0, 200),
  } as never);
  if (error) {
    await getSupabaseBrowserClient().storage.from(PROOF_BUCKET).remove([path]).then(() => undefined, () => undefined);
    throw actionError(error);
  }
  return data as { id: string; reference: string; statement_id: string };
}

export async function markCashReady(leaseId: string, month: string) {
  const { error } = await getSupabaseBrowserClient().rpc("student_rent_cash_ready", { p_lease: leaseId, p_month: month } as never);
  if (error) throw actionError(error);
}

export async function requestRentDelay(leaseId: string, month: string, kind: "request" | "report", date: string | null, reason: string) {
  const { error } = await getSupabaseBrowserClient().rpc("student_request_rent_delay", {
    p_lease: leaseId, p_month: month, p_kind: kind, p_date: date, p_reason: reason,
  } as never);
  if (error) throw actionError(error);
}

// Signed link (1 h) to one of the student's own proofs; `download` forces a download.
export async function proofUrl(path: string, download?: string) {
  const { data, error } = await getSupabaseBrowserClient().storage.from(PROOF_BUCKET)
    .createSignedUrl(path, 3600, download ? { download } : undefined);
  if (error || !data) throw new RentActionError("file_unavailable");
  return data.signedUrl;
}

// French message for an action error code (passed through t()).
export function rentErrorMessage(code: string): string {
  switch (code) {
    case "unavailable": return "Le suivi du loyer sera bientôt disponible.";
    case "not_authenticated": return "Connectez-vous pour continuer.";
    case "no_active_lease": return "Aucune location active.";
    case "month_not_open": return "Ce mois n’est pas encore ouvert au paiement.";
    case "already_paid": return "Le paiement de ce mois est déjà confirmé.";
    case "already_submitted": return "Une démarche est déjà en cours pour ce mois.";
    case "amount_mismatch": return "Le montant ne correspond pas au loyer à régler.";
    case "invalid_date": return "Indiquez une date valide.";
    case "payer_name_required": return "Indiquez le nom complet du payeur.";
    case "proof_required": return "Ajoutez votre justificatif.";
    case "upload_failed": return "Impossible d’envoyer le justificatif. Réessayez.";
    case "delay_exists": return "Une demande existe déjà pour ce mois.";
    case "reason_required": return "Indiquez un motif.";
    case "file_unavailable": return "Document indisponible pour le moment.";
    default: return "Une erreur est survenue. Réessayez.";
  }
}
