"use client";

import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Phone verification by SMS — DEMO MODE while the SMS provider / API is not connected.
//
// While SMS_SERVICE_READY is false: no SMS is sent, the code DEMO_CODE (000000) is the correct one,
// and a correct code marks the phone as verified right away (no review by the team) through
// student_confirm_phone_demo (migration 202611250005).
//
// To connect the real service: replace the bodies of sendPhoneCode and confirmPhoneCode with calls
// to the API (send the SMS; check the code and set student_profiles.is_phone_verified server-side),
// set SMS_SERVICE_READY to true and drop the database function student_confirm_phone_demo.
// The screens do not need to change.

export const SMS_SERVICE_READY = false;
export const DEMO_CODE = "000000";
export const PHONE_CODE_LENGTH = 6;
export const PHONE_RESEND_SECONDS = 60;

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function sendPhoneCode(phone: string): Promise<{ sentAt: number }> {
  if (!phone) throw new Error("Ajoute d’abord ton numéro de téléphone dans les paramètres du compte.");
  await wait(600);
  return { sentAt: Date.now() };
}

// true = code accepted and phone saved as verified; false = wrong code.
export async function confirmPhoneCode(code: string): Promise<boolean> {
  await wait(400);
  if (code !== DEMO_CODE) return false;
  const { error } = await getSupabaseBrowserClient().rpc("student_confirm_phone_demo");
  if (error) throw new Error(error.code === "PGRST202" ? "Vérification du téléphone indisponible pour le moment." : error.message);
  return true;
}
