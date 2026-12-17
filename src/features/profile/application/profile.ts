"use client";

import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { unsubscribeUser } from "@/features/notifications/application/push";
import type { Gender } from "@/features/auth/application/credentials";
import { invalidateVerificationBadge } from "@/features/verification/application/verification";

// The signed-in student's own profile (RLS: a student reads only their row).
export type StudentProfile = {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone_country_code: string;
  phone_number: string | null;
  gender: Gender | null;
  preferred_channel: "whatsapp" | "sms";
  university_id: string | null;
  is_phone_verified: boolean;
  is_email_verified: boolean;
  created_at: string;
};

export type University = {
  id: string; name: string; short_name?: string | null; areas?: string[] | null; image_url?: string | null; image_position?: string | null;
  is_partner?: boolean; partner_discount_pct?: number | null; partner_discount_months?: number | null;
};

export const CHANNEL_LABELS: Record<StudentProfile["preferred_channel"], string> = { whatsapp: "WhatsApp", sms: "SMS" };

const PROFILE_COLUMNS = "id, user_id, first_name, last_name, email, phone_country_code, phone_number, gender, preferred_channel, university_id, is_phone_verified, is_email_verified, created_at";

// Staff and client (landlord) accounts never get a student profile: they cannot use the student app.
export function isStudentAccount(user: { app_metadata?: Record<string, unknown> | null }) {
  const type = user.app_metadata?.account_type;
  return type !== "staff" && type !== "landlord";
}

// null = not signed in. A signed-in student whose profile row is missing (e.g. the signup
// trigger failed) gets it recreated from the signup details; a staff or client account is
// signed out of the student app.
export async function loadProfile(): Promise<StudentProfile | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from("student_profiles").select(PROFILE_COLUMNS).eq("user_id", session.user.id).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data as StudentProfile;

  if (!isStudentAccount(session.user)) {
    await signOut();
    return null;
  }
  const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
  const text = (key: string) => (typeof meta[key] === "string" ? (meta[key] as string).trim() : "");
  const phone = text("phone_number").replace(/\D/g, "") || null;
  const gender = text("gender");
  const { data: created, error: createError } = await supabase.from("student_profiles").insert({
    user_id: session.user.id,
    email: session.user.email?.toLowerCase() ?? null,
    first_name: text("first_name"),
    last_name: text("last_name"),
    phone_country_code: text("phone_country_code") || "+216",
    phone_number: phone,
    gender: gender === "female" || gender === "male" ? gender : null,
    preferred_channel: "sms",
    is_email_verified: Boolean(session.user.email_confirmed_at),
  } as never).select(PROFILE_COLUMNS).maybeSingle();
  if (createError || !created) throw new Error(createError?.message ?? "profile_missing");
  return created as StudentProfile;
}

export async function loadUniversities(): Promise<University[]> {
  // "*": the partner columns may not exist yet (migration 202611250009).
  const { data } = await getSupabaseBrowserClient().from("universities").select("*").eq("is_active", true).order("sort_order").order("name");
  return (data ?? []) as University[];
}

export type ProfileInput = { firstName: string; lastName: string; phone: string; gender: Gender | null; channel: StudentProfile["preferred_channel"]; universityId: string | null };

// E-mail is not part of the input: it cannot be changed by the student.
export async function updateProfile(input: ProfileInput) {
  const { error } = await getSupabaseBrowserClient().rpc("student_update_profile", {
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_phone_number: input.phone,
    p_gender: input.gender,
    p_preferred_channel: input.channel,
    p_university_id: input.universityId,
  } as never);
  if (error) throw new Error(error.code === "42883" || error.code === "PGRST202" ? "Mise à jour indisponible pour le moment." : error.message);
}

// The current password is checked first by signing in again with it.
export async function changePassword(email: string, current: string, next: string) {
  const supabase = getSupabaseBrowserClient();
  const check = await supabase.auth.signInWithPassword({ email, password: current });
  if (check.error) throw new Error("Mot de passe actuel incorrect.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new Error(error.message.includes("different") ? "Le nouveau mot de passe doit être différent de l’actuel." : "Impossible de changer le mot de passe. Réessayez.");
}

// End of the current suspension of new options (48 h after an expired option, 7 days after a late confirmation).
export async function loadSuspension(): Promise<string | null> {
  const { data } = await getSupabaseBrowserClient().from("student_suspensions").select("ends_at")
    .gt("ends_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1);
  return (data as { ends_at: string }[] | null)?.[0]?.ends_at ?? null;
}

export async function signOut() {
  // Before signing out (the session is needed): this phone must not receive this account's pushes anymore.
  await unsubscribeUser().catch(() => undefined);
  await getSupabaseBrowserClient().auth.signOut();
  invalidateVerificationBadge();
}
