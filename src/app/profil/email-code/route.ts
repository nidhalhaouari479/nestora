import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/shared/config/env";
import { getSupabaseAdminClient } from "@/shared/infrastructure/supabase/admin-client";
import { sendMail } from "@/shared/infrastructure/mail/mailer";
import { isValidEmail, normalizeEmail } from "@/features/auth/application/credentials";

// Change of the account e-mail (Profil › Mes coordonnées). The student is identified by the access
// token of their session; a 6-digit code is emailed to the NEW address through AlmaDwell's SMTP
// (same channel as the sign-up code). The address of the account changes only once the code is
// confirmed: Supabase Auth (login) and student_profiles (login by phone, back-office) together.
// Codes live in student_email_change_codes (migration 202612080050), service role only.

const MAX_ATTEMPTS = 5;
const lastSent = new Map<string, number>();

type Body = { action?: "send" | "confirm" | "cancel"; email?: string; code?: string };

function fail(status: number, message: string, code?: string) {
  return NextResponse.json({ ok: false, message, code }, { status });
}

function hash(userId: string, code: string) {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

function missingTable(error: { code?: string; message?: string } | null) {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || error.message?.includes("student_email_change_codes")));
}

async function emailCode(to: string, code: string) {
  const minutes = Math.round(env.otpExpirySeconds / 60);
  await sendMail({
    to,
    subject: `${code} — confirmez votre nouvelle adresse AlmaDwell`,
    text: `Bonjour,\n\nVotre code de vérification AlmaDwell est : ${code}\nIl confirme cette nouvelle adresse e-mail pour votre compte et reste valable ${minutes} minutes.\n\nSi vous n’avez rien demandé, ignorez cet e-mail : votre compte ne change pas.`,
    html: `<!doctype html><html lang="fr"><body style="margin:0;padding:32px 16px;background:#f8f7f3;font-family:Inter,Arial,sans-serif;color:#102e4b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;margin:0 auto;background:#fffefa;border:1px solid #dce4e9;border-radius:20px"><tr><td style="padding:32px 28px;text-align:center">
<p style="margin:0;font-size:22px;font-weight:850;letter-spacing:-0.5px;color:#01274d">Alma<span style="color:#078bc7">Dwell</span></p>
<h1 style="margin:24px 0 8px;font-size:24px;line-height:1.25">Confirmez votre adresse</h1>
<p style="margin:0;color:#526b80;font-size:15px;line-height:1.5">Saisissez ce code dans l’application pour utiliser cette adresse avec votre compte.</p>
<p style="margin:24px 0;font-size:36px;font-weight:800;letter-spacing:10px;color:#01274d">${code}</p>
<p style="margin:0;color:#526b80;font-size:13px;line-height:1.5">Ce code est valable ${minutes} minutes. Si vous n’avez rien demandé, ignorez cet e-mail.</p>
</td></tr></table></body></html>`,
  });
}

export async function POST(request: Request) {
  const admin = getSupabaseAdminClient();
  if (!admin) return fail(503, "Service indisponible pour le moment.");

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return fail(401, "Connectez-vous pour continuer.");
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return fail(401, "Session expirée. Connectez-vous à nouveau.");
  const user = auth.user;

  const body = (await request.json().catch(() => ({}))) as Body;

  if (body.action === "cancel") {
    const { error } = await admin.from("student_email_change_codes").delete().eq("user_id", user.id);
    if (missingTable(error)) return fail(503, "Modification de l’e-mail bientôt disponible.", "unavailable");
    return NextResponse.json({ ok: true });
  }

  if (body.action === "send") {
    const email = normalizeEmail(body.email ?? "");
    if (!isValidEmail(email)) return fail(400, "Saisissez une adresse e-mail valide.");
    if (email === normalizeEmail(user.email ?? "")) return fail(400, "Choisissez une adresse différente.");
    const last = lastSent.get(user.id) ?? 0;
    if (Date.now() - last < env.otpResendSeconds * 1000) {
      return fail(429, `Patientez ${env.otpResendSeconds} secondes avant de redemander un code.`);
    }
    const { data: taken } = await admin.from("student_profiles").select("id").eq("email", email).neq("user_id", user.id).limit(1).maybeSingle();
    if (taken) return fail(409, "Cette adresse est déjà utilisée par un autre compte.");

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const { error } = await admin.from("student_email_change_codes").upsert({
      user_id: user.id, new_email: email, code_hash: hash(user.id, code), attempts: 0,
      expires_at: new Date(Date.now() + env.otpExpirySeconds * 1000).toISOString(), created_at: new Date().toISOString(),
    });
    if (missingTable(error)) return fail(503, "Modification de l’e-mail bientôt disponible.", "unavailable");
    if (error) return fail(500, "Impossible de préparer le code. Réessayez.");
    try {
      await emailCode(email, code);
    } catch (cause) {
      console.error("[email-change]", cause);
      return fail(502, "L’e-mail n’a pas pu partir. Réessayez dans un instant.");
    }
    lastSent.set(user.id, Date.now());
    return NextResponse.json({ ok: true, email, codeLength: 6 });
  }

  if (body.action === "confirm") {
    const code = (body.code ?? "").replace(/\D/g, "");
    const { data: row, error } = await admin.from("student_email_change_codes").select("new_email, code_hash, attempts, expires_at").eq("user_id", user.id).maybeSingle();
    if (missingTable(error)) return fail(503, "Modification de l’e-mail bientôt disponible.", "unavailable");
    if (!row) return fail(400, "Aucune demande en cours. Demandez un nouveau code.", "no_request");
    if (new Date(row.expires_at).getTime() < Date.now()) return fail(400, "Code expiré. Demandez un nouveau code.", "expired");
    if (row.attempts >= MAX_ATTEMPTS) return fail(429, "Trop d’essais. Demandez un nouveau code.", "too_many");
    if (hash(user.id, code) !== row.code_hash) {
      await admin.from("student_email_change_codes").update({ attempts: row.attempts + 1 }).eq("user_id", user.id);
      return fail(400, "Code incorrect. Vérifiez l’e-mail reçu.", "wrong_code");
    }

    const update = await admin.auth.admin.updateUserById(user.id, { email: row.new_email, email_confirm: true });
    if (update.error) {
      const used = update.error.code === "email_exists" || /already/i.test(update.error.message);
      return fail(used ? 409 : 500, used ? "Cette adresse est déjà utilisée par un autre compte." : "Impossible de modifier l’adresse. Réessayez.");
    }
    // Recorded in the profile history (and notified) by the database triggers.
    await admin.from("student_profiles").update({ email: row.new_email, is_email_verified: true }).eq("user_id", user.id);
    await admin.from("student_email_change_codes").delete().eq("user_id", user.id);
    return NextResponse.json({ ok: true, email: row.new_email });
  }

  return fail(400, "Action inconnue.");
}
