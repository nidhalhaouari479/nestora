"use client";

import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { invalidateVerificationBadge } from "@/features/verification/application/verification";
import { DEMO_CODE } from "@/features/verification/application/phone-verification";
import { updateProfile, type ProfileInput } from "./profile";

// Account changes of Profil V4 (migration 202612080050): name changes reviewed by the team,
// phone change confirmed by code, e-mail change confirmed by a code sent to the new address,
// notification preferences. Every function keeps working (or says « bientôt disponible »)
// before the migration is applied.

export const UNAVAILABLE = "Cette fonction sera bientôt disponible.";

type DbError = { code?: string; message?: string } | null;

export function isMissingFunction(error: DbError) {
  return Boolean(error && (error.code === "PGRST202" || error.code === "42883" || error.code === "42703" || error.code === "PGRST205" || error.code === "42P01"
    || error.message?.includes("Could not find the function")));
}

function fail(error: DbError, fallback = "Une erreur est survenue. Réessayez."): never {
  if (isMissingFunction(error)) throw new Error(UNAVAILABLE);
  throw new Error(error?.message || fallback);
}

export type NameChange = {
  id: string; status: "pending" | "approved" | "rejected"; first_name: string; last_name: string;
  created_at: string; reviewed_at: string | null; review_note: string | null;
};

export type AccountRequests = {
  name_locked: boolean;
  name_change: NameChange | null;
  phone_change: { number: string; requested_at: string } | null;
  email_change: { address: string; expires_at: string } | null;
};

// null = not available yet (migration missing) or signed out.
export async function loadAccountRequests(): Promise<AccountRequests | null> {
  const { data, error } = await getSupabaseBrowserClient().rpc("student_account_requests");
  if (error) return null;
  return data as AccountRequests | null;
}

// Name, gender, contact channel, faculty. A name change goes to the team once the identity is sent.
export async function saveIdentity(input: ProfileInput, current: { firstName: string; lastName: string }, nameLocked: boolean) {
  const nameChanged = input.firstName !== current.firstName || input.lastName !== current.lastName;
  if (nameChanged && nameLocked) {
    await updateProfile({ ...input, firstName: current.firstName, lastName: current.lastName });
    await requestNameChange(input.firstName, input.lastName);
    return "requested" as const;
  }
  try {
    await updateProfile(input);
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes("name_change_requires_review")) {
      await updateProfile({ ...input, firstName: current.firstName, lastName: current.lastName });
      await requestNameChange(input.firstName, input.lastName);
      return "requested" as const;
    }
    throw cause;
  }
  return "saved" as const;
}

export async function requestNameChange(firstName: string, lastName: string) {
  const { error } = await getSupabaseBrowserClient().rpc("student_request_name_change", { p_first_name: firstName, p_last_name: lastName } as never);
  if (error) fail(error);
}

export async function cancelNameChange() {
  const { error } = await getSupabaseBrowserClient().rpc("student_cancel_name_change");
  if (error) fail(error);
}

// ---------------------------------------------------------------------------
// Phone change. The SMS service is not connected yet: like the verification step of the profile,
// the code is checked by phone-verification.ts (DEMO MODE, code 000000), then the database applies
// the new number. Before migration 202612080050 the old path is used: the number is saved
// (unverified) then confirmed with student_confirm_phone_demo.
// ---------------------------------------------------------------------------
export type PhoneChangeMode = "pending" | "legacy";

export async function startPhoneChange(phone: string, legacy: () => Promise<void>): Promise<PhoneChangeMode> {
  const { error } = await getSupabaseBrowserClient().rpc("student_start_phone_change", { p_phone_number: phone } as never);
  if (!error) return "pending";
  if (!isMissingFunction(error)) throw new Error(error.message);
  await legacy();
  return "legacy";
}

export async function confirmPhoneChange(code: string, mode: PhoneChangeMode): Promise<boolean> {
  if (code !== DEMO_CODE) return false;
  const supabase = getSupabaseBrowserClient();
  const { error } = mode === "pending"
    ? await supabase.rpc("student_confirm_phone_change_demo")
    : await supabase.rpc("student_confirm_phone_demo");
  if (error) fail(error);
  invalidateVerificationBadge();
  return true;
}

export async function cancelPhoneChange() {
  const { error } = await getSupabaseBrowserClient().rpc("student_cancel_phone_change");
  if (error && !isMissingFunction(error)) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// E-mail change: code sent to the new address by the application server (/profil/email-code).
// ---------------------------------------------------------------------------
async function emailRequest(body: Record<string, string>) {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Connectez-vous pour continuer.");
  let response: Response;
  try {
    response = await fetch("/profil/email-code", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Impossible de joindre le service. Vérifiez votre connexion.");
  }
  const result = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; email?: string };
  if (!result.ok) throw new Error(result.message ?? "Une erreur est survenue. Réessayez.");
  return result;
}

export async function sendEmailChangeCode(email: string) {
  await emailRequest({ action: "send", email });
}

export async function confirmEmailChange(code: string) {
  const result = await emailRequest({ action: "confirm", code });
  // The session keeps the old address until it is refreshed.
  await getSupabaseBrowserClient().auth.refreshSession().catch(() => undefined);
  invalidateVerificationBadge();
  return result.email ?? null;
}

export async function cancelEmailChange() {
  await emailRequest({ action: "cancel" }).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Notification preferences
// ---------------------------------------------------------------------------
export type NotificationPreferences = { housing_updates: boolean; news: boolean; updated_at: string | null };

// null = not available yet (migration missing).
export async function loadNotificationPreferences(): Promise<NotificationPreferences | null> {
  const { data, error } = await getSupabaseBrowserClient().rpc("student_notification_preferences");
  if (error) return null;
  return data as NotificationPreferences | null;
}

export async function saveNotificationPreferences(value: { housing_updates: boolean; news: boolean }) {
  const { data, error } = await getSupabaseBrowserClient().rpc("student_set_notification_preferences", {
    p_housing_updates: value.housing_updates, p_news: value.news,
  } as never);
  if (error) fail(error);
  return data as NotificationPreferences;
}
