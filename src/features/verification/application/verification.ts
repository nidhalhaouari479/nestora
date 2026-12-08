"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Profile verification (migration 202611250003). Documents go to a private bucket, then the team
// accepts or refuses them in the backoffice; a refusal comes back as a notification with the reason.

export const DOCUMENTS_BUCKET = "student-documents";
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type VerificationKind = "identity" | "faculty" | "photo";
export type DocumentType = "cin" | "passport" | "enrollment_certificate" | "student_card" | "photo";
export type VerificationState = "none" | "pending" | "approved" | "rejected";

export type VerificationRequest = {
  id: string;
  status: Exclude<VerificationState, "none">;
  document_type: DocumentType;
  document_number: string | null;
  file_paths: string[];
  submitted_at: string;
  review_note: string | null;
  reviewed_at: string | null;
  university_name: string | null;
};

export type VerificationStatus = {
  identity: VerificationRequest | null;
  faculty: VerificationRequest | null;
  photo: VerificationRequest | null;
  photo_path: string | null;
  // Missing before migration 202611250004.
  email?: { verified: boolean; address: string | null };
  phone: { verified: boolean; number: string | null };
  university_id: string | null;
  university_name: string | null;
  // Partner offer of the student's faculty (migration 202611250009); eligible once the faculty is verified.
  partner?: { discount_pct: number; discount_months: number; eligible: boolean } | null;
  identity_ready: boolean;
  done: number;
  total: number;
};

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  cin: "Carte d’identité",
  passport: "Passeport",
  enrollment_certificate: "Attestation d’inscription",
  student_card: "Carte étudiant",
  photo: "Photo",
};

export const STATE_LABELS: Record<VerificationState, string> = {
  none: "À faire",
  pending: "En attente de validation",
  approved: "Vérifié",
  rejected: "Refusé",
};

export const IDENTITY_REQUIRED_MESSAGE = "Vérifiez votre identité (carte d’identité ou passeport) avant de demander une visite ou de louer.";

export function stateOf(request: VerificationRequest | null): VerificationState {
  return request?.status ?? "none";
}

// null = not signed in.
export async function loadVerificationStatus(): Promise<VerificationStatus | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.rpc("student_verification_status");
  if (error) throw new Error(error.message);
  return data as VerificationStatus | null;
}

export function useVerificationStatus() {
  const [state, setState] = useState<{ status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; value: VerificationStatus }>({ status: "loading" });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    loadVerificationStatus()
      .then((value) => { if (alive) setState(value ? { status: "ready", value } : { status: "anonymous" }); })
      .catch(() => { if (alive) setState({ status: "error" }); });
    return () => { alive = false; };
  }, [version]);
  return {
    state,
    refresh: () => {
      invalidateVerificationBadge();
      setVersion((value) => value + 1);
    },
  };
}

// ---------------------------------------------------------------------------
// « ! » on the Profil tab of the bottom bar while the profile is not fully verified.
// Cached 30 s (the bar is mounted on every page); cleared when a step changes.
// ---------------------------------------------------------------------------
const BADGE_TTL_MS = 30_000;
const VERIFICATION_CHANGED_EVENT = "nestora:verification-changed";
let badgeCache: { at: number; value: Promise<boolean> } | null = null;

function loadIncomplete() {
  if (!badgeCache || Date.now() - badgeCache.at > BADGE_TTL_MS) {
    badgeCache = {
      at: Date.now(),
      // Signed out or unavailable: no badge.
      value: loadVerificationStatus().then((status) => Boolean(status && status.done < status.total)).catch(() => false),
    };
  }
  return badgeCache.value;
}

export function invalidateVerificationBadge() {
  badgeCache = null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(VERIFICATION_CHANGED_EVENT));
}

export function useProfileIncomplete() {
  const [incomplete, setIncomplete] = useState(false);
  useEffect(() => {
    let alive = true;
    const update = () => { void loadIncomplete().then((value) => { if (alive) setIncomplete(value); }); };
    update();
    window.addEventListener(VERIFICATION_CHANGED_EVENT, update);
    return () => {
      alive = false;
      window.removeEventListener(VERIFICATION_CHANGED_EVENT, update);
    };
  }, []);
  return incomplete;
}

// "checking" while loading; "anonymous" when signed out (the forms ask to sign in themselves).
// "unavailable" when the database is not migrated yet: the flows are not blocked.
export function useIdentityReady(): "checking" | "anonymous" | "ready" | "missing" | "unavailable" {
  const { state } = useVerificationStatus();
  if (state.status === "loading") return "checking";
  if (state.status === "anonymous") return "anonymous";
  if (state.status === "error") return "unavailable";
  return state.value.identity_ready ? "ready" : "missing";
}

export function validateDocument(file: File, imagesOnly = false) {
  const types = imagesOnly ? PHOTO_TYPES : DOCUMENT_TYPES;
  if (!types.includes(file.type)) return imagesOnly ? "Ajoutez une image JPG, PNG ou WEBP." : "Ajoutez une photo (JPG, PNG, WEBP, HEIC) ou un PDF.";
  if (file.size > DOCUMENT_MAX_BYTES) return "Le fichier dépasse 10 Mo.";
  return null;
}

// Uploads into the student's own folder, then records the request.
export async function submitVerification(kind: VerificationKind, documentType: DocumentType, documentNumber: string | null, files: File[]) {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connectez-vous pour continuer.");
  const stamp = Date.now();
  const paths: string[] = [];
  for (const [index, file] of files.entries()) {
    const extension = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const path = `${session.user.id}/${kind}/${stamp}-${index + 1}.${extension}`;
    const upload = await supabase.storage.from(DOCUMENTS_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) throw new Error("Impossible d’envoyer le document. Réessayez.");
    paths.push(path);
  }
  const { error } = await supabase.rpc("student_submit_verification", {
    p_kind: kind, p_document_type: documentType, p_document_number: documentNumber, p_paths: paths,
  } as never);
  if (error) throw new Error(error.code === "PGRST202" ? "Vérification indisponible pour le moment." : error.message);
}

// Short-lived link to the student's own profile photo (private bucket).
export async function signedPhotoUrl(path: string | null) {
  if (!path) return null;
  const { data } = await getSupabaseBrowserClient().storage.from(DOCUMENTS_BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export function usePhotoUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void signedPhotoUrl(path ?? null).then((value) => { if (alive) setUrl(value); });
    return () => { alive = false; };
  }, [path]);
  return path ? url : null;
}
