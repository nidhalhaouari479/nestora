"use client";

import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Wallet + referral code (migration 202611250001). The balance only changes inside the database:
// start amount when the wallet is created, then referral rewards once a booking payment is confirmed.

export type WalletTransaction = {
  id: string;
  kind: "start_bonus" | "referral_owner" | "referral_user";
  amount_tnd: number;
  balance_after_tnd: number;
  label: string;
  created_at: string;
};

export type Wallet = {
  balance_tnd: number;
  referral_code: string;
  start_amount_tnd: number;
  created_at: string;
  transactions: WalletTransaction[];
  referrals_rewarded: number;
  referrals_pending: number;
  used_code: { code: string; status: "pending" | "rewarded"; reward_tnd: number } | null;
  owner_reward_tnd: number;
  user_reward_tnd: number;
};

export type ReferralProblem = "format" | "unknown" | "own_code" | "already_used" | "not_authenticated";

export const REFERRAL_MESSAGES: Record<ReferralProblem, string> = {
  format: "Le code contient 6 lettres ou chiffres.",
  unknown: "Ce code n’existe pas. Vérifie-le auprès de la personne qui te l’a donné.",
  own_code: "Tu ne peux pas utiliser ton propre code.",
  already_used: "Tu as déjà utilisé un code de parrainage.",
  not_authenticated: "Connecte-toi pour utiliser un code.",
};

// "5 TND", "7,50 TND".
export function formatTnd(value: number | string) {
  const amount = Number(value);
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: 2 }).format(amount)} TND`;
}

export function normalizeCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

// null = not signed in.
export async function loadWallet(): Promise<Wallet | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.rpc("student_wallet");
  if (error) throw new Error(error.message);
  return data as Wallet | null;
}

export async function checkReferralCode(code: string): Promise<{ valid: true; code: string } | { valid: false; reason: ReferralProblem }> {
  const { data, error } = await getSupabaseBrowserClient().rpc("student_check_referral_code", { p_code: code } as never);
  if (error) throw new Error(error.message);
  const result = data as { valid: boolean; reason: ReferralProblem | null; code?: string };
  return result.valid ? { valid: true, code: result.code ?? code } : { valid: false, reason: result.reason ?? "unknown" };
}

// Attaches the code to the rental case; rewards are credited when the team confirms the payment.
export async function applyReferralCode(caseId: string, code: string) {
  const { error } = await getSupabaseBrowserClient().rpc("student_apply_referral_code", { p_case: caseId, p_code: code } as never);
  if (error) throw new Error(REFERRAL_MESSAGES[error.message as ReferralProblem] ?? error.message);
}
