// Move-in journey of a rental case: 6 phases, one state computed from the real records
// (payments, lease, lease_move_ins). Copy comes from AlmaDwell_Student_App_Audit.html (moveStates).

export type MovePhoto = { url: string; position: string } | null;

export type MoveListing = {
  slug: string; title: string; neighborhood: string; city?: string | null; price_tnd?: number | null; photo: MovePhoto;
};

export type MovePayment = {
  id?: string;
  reference: string;
  kind: "initial" | "balance";
  status: "submitted" | "reconciled" | "rejected";
  review_status?: string | null;
  amount_tnd: number;
  expected_tnd?: number | null;
  payer_name?: string | null;
  submitted_at: string;
  reconciled_at: string | null;
  proof_path?: string | null;
};

export type ConditionItem = { label: string; value: string; note: string };
export type EquipmentItem = { label: string; qty: number; condition: string; note: string };

export type MoveInRecord = {
  contract_version: number;
  contract_shared_at: string | null;
  contract_document: { path: string; name: string; at: string } | null;
  contract_decision: "accepted" | "changes" | null;
  contract_decision_version: number | null;
  contract_decision_at: string | null;
  contract_change_request: string | null;
  contract_approved_at: string | null;
  correction_message: string | null;
  correction_at: string | null;
  arrival_proposed_at: string | null;
  appointment_date: string | null;
  appointment_time: string | null;
  place: string | null;
  arrival_decision: "accepted" | "rejected" | null;
  arrival_decision_at: string | null;
  arrival_alternative: string | null;
  arrival_note: string | null;
  confirmed_at: string | null;
  student_keys_received_at: string | null;
  completed_at: string | null;
  keys_count: number | null;
  condition_items: ConditionItem[];
  equipment_items: EquipmentItem[];
};

export type MoveLease = {
  id: string;
  reference: string;
  status: "draft" | "active" | "ended" | "cancelled";
  monthly_rent_tnd: number;
  deposit_tnd: number;
  start_date: string;
  end_date: string;
  initial_paid_tnd: number;
  balance_due_tnd: number;
  signed_document: { path: string } | null;
  maps_url: string | null;
  move_in: MoveInRecord | null;
};

export type MoveDossier = {
  case_id: string;
  case_reference: string;
  case_status: "open" | "payment_review" | "contract" | "move_in" | "closed" | "cancelled";
  created_at: string;
  listing: MoveListing | null;
  payments: MovePayment[];
  lease: MoveLease | null;
  // Read from student_my_housing() because student_move_in() is not available yet (migration 202612080030).
  fallback?: boolean;
};

export type MoveState =
  | "start" | "contract" | "review" | "contractsubmitted" | "contractchanges" | "correction"
  | "balance" | "balancewait" | "arrivalwait" | "arrival" | "keys" | "done";

export type Tone = "wait" | "action" | "correction" | "done";

// [icon, title, completed status] — prototype movePhases.
export const PHASES = [
  { icon: "wallet", title: "Dépôt de réservation", done: "Paiement validé", short: "Dépôt" },
  { icon: "file", title: "Contrat de location", done: "Préparation et relecture validées", short: "Contrat" },
  { icon: "receipt", title: "Paiement du solde", done: "Paiement confirmé", short: "Solde" },
  { icon: "calendar", title: "Préparation de l’arrivée", done: "Arrivée confirmée", short: "Arrivée" },
  { icon: "key", title: "Remise des clés", done: "Clés remises", short: "Clés" },
  { icon: "homecheck", title: "Emménagement terminé", done: "Dossier finalisé", short: "Emménagement" },
] as const;

// Copy shown before a phase is reached (prototype phaseRuntime `copies`).
export const PHASE_UPCOMING_COPY = [
  "Le paiement de réservation et les conditions requises doivent être validés avant la confirmation.",
  "AlmaDwell prépare le contrat et vous permet de consulter les documents disponibles.",
  "Le solde du premier mois est dû selon les modalités du contrat et du rendez-vous convenu.",
  "La date et les informations pratiques seront communiquées après validation.",
  "La signature et la remise des clés sont coordonnées au rendez-vous d’emménagement.",
  "Le dossier sera finalisé après les confirmations requises.",
];

export type StateCopy = { phase: number; tone: Tone; status: string; title: string; copy: string; owner: string; cta: string; date?: boolean };

export const MOVE_STATES: Record<MoveState, StateCopy> = {
  start: { phase: 1, tone: "wait", status: "Paiement en vérification", title: "Votre justificatif est en cours de vérification.", copy: "AlmaDwell vérifie votre paiement. Votre réservation n’est pas encore confirmée.", owner: "En attente de validation par AlmaDwell", cta: "Voir le suivi du paiement" },
  contract: { phase: 2, tone: "wait", status: "Contrat en préparation", title: "Nous préparons votre contrat.", copy: "Nous préparons votre contrat de location. Nous vous informerons lorsqu’il sera prêt à relire.", owner: "Vous n’avez rien à faire pour le moment.", cta: "Voir cette étape" },
  review: { phase: 2, tone: "action", status: "Action requise", title: "Votre contrat est prêt. Relisez-le avant de confirmer votre accord.", copy: "Consultez le contrat et vérifiez vos informations avant la suite du parcours.", owner: "Votre confirmation est attendue", cta: "Consulter mon contrat" },
  contractsubmitted: { phase: 2, tone: "wait", status: "Confirmation transmise", title: "Nous avons reçu votre accord.", copy: "AlmaDwell doit encore valider le contrat avant de débloquer le paiement du solde.", owner: "En attente de validation par AlmaDwell", cta: "Voir le suivi du contrat" },
  contractchanges: { phase: 2, tone: "wait", status: "Modifications demandées", title: "Votre demande est en cours de traitement.", copy: "AlmaDwell examine les modifications ou clauses souhaitées. Vous pourrez relire la nouvelle version lorsqu’elle sera disponible.", owner: "En attente de réponse d’AlmaDwell", cta: "Voir ma demande" },
  correction: { phase: 2, tone: "correction", status: "Correction demandée", title: "Un élément de votre dossier nécessite une correction.", copy: "Consultez la demande de correction avant de poursuivre. Les informations exactes seront fournies dans votre dossier.", owner: "Action requise de votre part", cta: "Voir la demande" },
  balance: { phase: 3, tone: "action", status: "Solde à régler", title: "Votre solde reste à régler.", copy: "Retrouvez le montant et les modalités prévues dans votre dossier, selon le contrat et le rendez-vous convenu.", owner: "Action selon les modalités de votre dossier", cta: "Régler le solde" },
  balancewait: { phase: 3, tone: "wait", status: "Paiement en vérification", title: "Votre paiement est en cours de vérification.", copy: "AlmaDwell vérifie la réception du solde. Aucune nouvelle remise n’est demandée à ce stade.", owner: "En attente de validation par AlmaDwell", cta: "Voir le suivi" },
  arrivalwait: { phase: 4, tone: "wait", status: "Arrivée à confirmer", title: "Nous préparons votre arrivée.", copy: "Les informations pratiques et le rendez-vous sont en préparation. Aucune date n’est encore confirmée.", owner: "AlmaDwell prépare les informations", cta: "Voir cette étape" },
  arrival: { phase: 5, tone: "action", status: "Arrivée confirmée", title: "Votre emménagement approche.", copy: "Retrouvez les informations utiles pour votre arrivée et la remise des clés.", owner: "Informations à consulter", cta: "Préparer mon arrivée", date: true },
  keys: { phase: 5, tone: "action", status: "Remise à confirmer", title: "Vos clés, le jour de votre arrivée.", copy: "La remise a lieu au rendez-vous d’emménagement. La réception doit être confirmée après la remise effective.", owner: "À confirmer après réception", cta: "Voir la remise des clés", date: true },
  done: { phase: 6, tone: "done", status: "Dossier finalisé", title: "Bienvenue chez vous !", copy: "Votre emménagement est terminé. Votre dossier reste accessible dans vos documents.", owner: "Parcours terminé", cta: "Consulter mes documents", date: true },
};

export type Journey = {
  state: MoveState;
  copy: StateCopy;
  phase: number;
  completed: number; // number of validated phases (0–6)
  finished: boolean;
  rent: number;
  initialPaid: number;
  due: number;
  initialPayment: MovePayment | null;
  balancePayment: MovePayment | null;
  initialRejected: boolean;
  balanceRejected: boolean;
  moveIn: MoveInRecord | null;
  arrivalDate: string | null; // ISO yyyy-mm-dd, proposed or confirmed
  keysDeclared: boolean;
};

const sum = (items: MovePayment[]) => items.reduce((total, item) => total + Number(item.amount_tnd || 0), 0);

// "2026-12-08" in Africa/Tunis.
export function tunisToday(now = new Date()): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function daysBetween(fromIso: string, toIso: string) {
  return Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86400000);
}

function pickState(dossier: MoveDossier, today: string, ctx: { depositOk: boolean; balanceOk: boolean; balancePending: boolean }): MoveState {
  const moveIn = dossier.lease?.move_in ?? null;
  if (moveIn?.completed_at) return "done";
  if (dossier.fallback && dossier.case_status === "closed") return "done";
  if (!ctx.depositOk) return "start";
  if (!moveIn || !moveIn.contract_approved_at) {
    if (dossier.fallback && dossier.case_status === "move_in") return "arrivalwait";
    if (moveIn?.correction_message) return "correction";
    if (!moveIn || moveIn.contract_version === 0) return "contract";
    if (moveIn.contract_decision === "accepted") return "contractsubmitted";
    if (moveIn.contract_decision === "changes") return "contractchanges";
    return "review";
  }
  if (!ctx.balanceOk) return ctx.balancePending ? "balancewait" : "balance";
  if (!moveIn.confirmed_at || !moveIn.appointment_date) return "arrivalwait";
  return moveIn.appointment_date > today ? "arrival" : "keys";
}

export function computeJourney(dossier: MoveDossier, today = tunisToday()): Journey {
  const moveIn = dossier.lease?.move_in ?? null;
  const initial = dossier.payments.filter((payment) => payment.kind === "initial");
  const balance = dossier.payments.filter((payment) => payment.kind === "balance");
  const initialVerified = initial.filter((payment) => payment.status === "reconciled");
  const rent = dossier.lease?.monthly_rent_tnd ?? dossier.listing?.price_tnd ?? 0;
  const initialPaid = dossier.lease?.initial_paid_tnd ?? sum(initialVerified);
  const due = dossier.lease ? Number(dossier.lease.balance_due_tnd ?? Math.max(rent - initialPaid, 0)) : Math.max(rent - initialPaid, 0);

  // Staff progress on the lease also proves the reservation was secured (payment checked outside the platform).
  const depositOk = initialVerified.length > 0 || Boolean(moveIn && (moveIn.contract_version > 0 || moveIn.contract_approved_at || moveIn.confirmed_at));
  const balanceVerified = balance.some((payment) => payment.status === "reconciled");
  const balancePending = balance.some((payment) => payment.status === "submitted");
  const balanceOk = due <= 0 || balanceVerified || Boolean(moveIn?.confirmed_at);

  const state = pickState(dossier, today, { depositOk, balanceOk, balancePending });
  const copy = MOVE_STATES[state];
  const finished = state === "done";
  const latest = (items: MovePayment[]) => items.length ? items[items.length - 1] : null;
  return {
    state,
    copy,
    phase: copy.phase,
    completed: finished ? 6 : copy.phase - 1,
    finished,
    rent,
    initialPaid,
    due,
    initialPayment: initialVerified.length ? initialVerified[initialVerified.length - 1] : latest(initial),
    balancePayment: balance.find((payment) => payment.status !== "rejected") ?? latest(balance),
    initialRejected: state === "start" && initial.length > 0 && initial.every((payment) => payment.status === "rejected"),
    balanceRejected: state === "balance" && balance.length > 0,
    moveIn,
    arrivalDate: moveIn?.appointment_date ?? null,
    keysDeclared: Boolean(moveIn?.student_keys_received_at),
  };
}

// Active dossiers first (most recent first), finished ones after.
export function sortDossiers(dossiers: MoveDossier[]) {
  const today = tunisToday();
  return [...dossiers].sort((a, b) => {
    const doneA = computeJourney(a, today).finished ? 1 : 0;
    const doneB = computeJourney(b, today).finished ? 1 : 0;
    return doneA - doneB || b.created_at.localeCompare(a.created_at);
  });
}

export type MoveDocument = { key: string; kind: "reservation" | "contract" | "balance" | "condition" | "signed"; title: string; titleVars?: Record<string, number>; detail: string; bucket?: "payment-proofs" | "contract-documents"; path?: string; href?: string };

// Files of a dossier the student can open (proofs, contract version, signed contract, condition report).
export function dossierDocuments(dossier: MoveDossier, journey: Journey): MoveDocument[] {
  const docs: MoveDocument[] = [];
  const fileName = (path: string) => path.split("/").pop() ?? path;
  const initial = journey.initialPayment;
  if (initial?.proof_path) docs.push({ key: "reservation", kind: "reservation", title: "Justificatif de réservation", detail: fileName(initial.proof_path), bucket: "payment-proofs", path: initial.proof_path });
  const contract = journey.moveIn?.contract_document;
  if (contract?.path) docs.push({ key: "contract", kind: "contract", title: "Contrat de location · version {n}", titleVars: { n: journey.moveIn?.contract_version ?? 1 }, detail: contract.name || fileName(contract.path), bucket: "contract-documents", path: contract.path });
  const balance = journey.balancePayment;
  if (balance?.proof_path) docs.push({ key: "balance", kind: "balance", title: "Justificatif du solde", detail: fileName(balance.proof_path), bucket: "payment-proofs", path: balance.proof_path });
  if (journey.moveIn?.confirmed_at && (journey.moveIn.condition_items.length || journey.moveIn.equipment_items.length)) {
    docs.push({ key: "condition", kind: "condition", title: "État des lieux & inventaire", detail: "Document du dossier", href: `/mon-logement/emmenagement/etat-des-lieux?dossier=${dossier.case_id}` });
  }
  const signed = dossier.lease?.signed_document;
  if (signed?.path) docs.push({ key: "signed", kind: "signed", title: "Contrat signé", detail: fileName(signed.path), bucket: "contract-documents", path: signed.path });
  return docs;
}
