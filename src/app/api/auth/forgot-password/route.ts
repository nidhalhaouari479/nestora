import { NextResponse } from "next/server";
import { env } from "@/shared/config/env";
import { getSupabaseAdminClient } from "@/shared/infrastructure/supabase/admin-client";
import { isValidEmail, normalizeEmail } from "@/features/auth/application/credentials";
import { canSendCode, sendPasswordResetCode } from "@/features/auth/infrastructure/verification-code";

// « Mot de passe oublié » — emails a 6-digit code (never a link). Always answers the same way whether the
// account exists or not, so it cannot be used to discover accounts.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const email = normalizeEmail(body.email ?? "");
  if (!isValidEmail(email)) return NextResponse.json({ ok: false, message: "Entre une adresse email valide." }, { status: 400 });
  if (!canSendCode(email)) {
    return NextResponse.json({ ok: false, message: `Patiente ${env.otpResendSeconds} secondes avant de redemander un code.` }, { status: 429 });
  }

  const admin = getSupabaseAdminClient();
  if (!admin) return NextResponse.json({ ok: false, message: "Service indisponible." }, { status: 503 });

  let codeLength: number = env.otpLength;
  try {
    const result = await sendPasswordResetCode(admin, email);
    if (result.ok) codeLength = result.codeLength;
    else if (result.error.status !== 404 && result.error.code !== "user_not_found") console.error("[forgot-password]", result.error.code, result.error.message);
  } catch (error) {
    console.error("[forgot-password] email", error);
    return NextResponse.json({ ok: false, message: "L’email n’a pas pu partir. Réessaie dans un instant." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, codeLength });
}
