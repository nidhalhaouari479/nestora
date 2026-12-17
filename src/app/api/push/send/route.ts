import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/shared/infrastructure/supabase/admin-client";
import { sendNotificationPush } from "@/features/notifications/infrastructure/push-sender";

// Called by the database (trigger notifications_push → pg_net) for every new notification.
// Protected by PUSH_WEBHOOK_SECRET, the same value as public.push_settings.secret.
function authorized(request: Request) {
  const secret = process.env.PUSH_WEBHOOK_SECRET ?? "";
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (secret.length < 32 || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ ok: false }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { notification_id?: unknown };
  const id = typeof body.notification_id === "string" ? body.notification_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false, message: "notification_id manquant." }, { status: 400 });

  const admin = getSupabaseAdminClient();
  if (!admin) return NextResponse.json({ ok: false, message: "Service indisponible." }, { status: 503 });
  try {
    const result = await sendNotificationPush(admin, id);
    return NextResponse.json({ ok: true, ...result }, { status: result.status === "not_configured" ? 503 : 200 });
  } catch (error) {
    console.error("[push]", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
