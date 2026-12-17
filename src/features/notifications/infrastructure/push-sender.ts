import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/shared/config/env";

// Sends a stored notification as a Web Push to every device of its student (server only).
// Called by /api/push/send, itself called by the database trigger on public.notifications.

type StoredNotification = { id: string; user_id: string; type: string; title: string; body: string; link: string | null };
type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };

export type PushPayload = { title: string; body: string; url: string; tag: string };

let configured = false;

// VAPID identity of the app. VAPID_SUBJECT should be a mailto: or https: contact in production (Apple checks it).
function configure() {
  if (configured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  if (!publicKey || !privateKey) return false;
  const subject = process.env.VAPID_SUBJECT || (env.appUrl.startsWith("https://") ? env.appUrl : "https://localhost");
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

// Push follows the student's preferences (Profil → Notifications): option and visit follow-up only when
// « Suivi de mon logement » is on, team news only when « Actualités » is on. Account, payment, rent and
// rental-file messages are essential and always sent.
async function allowedByPreferences(admin: SupabaseClient, notification: StoredNotification) {
  const housing = /^(visit_|hold_)/.test(notification.type) || notification.type === "suspension_started";
  const news = notification.type === "announcement";
  if (!housing && !news) return true;
  const { data } = await admin.from("student_notification_preferences").select("housing_updates, news")
    .eq("user_id", notification.user_id).maybeSingle();
  const prefs = data as { housing_updates: boolean; news: boolean } | null;
  return housing ? prefs?.housing_updates ?? true : prefs?.news ?? false;
}

export async function sendNotificationPush(admin: SupabaseClient, notificationId: string) {
  if (!configure()) return { status: "not_configured" as const, sent: 0, removed: 0 };

  const { data: notification } = await admin.from("notifications").select("id, user_id, type, title, body, link")
    .eq("id", notificationId).maybeSingle<StoredNotification>();
  if (!notification) return { status: "not_found" as const, sent: 0, removed: 0 };
  if (!(await allowedByPreferences(admin, notification))) return { status: "muted" as const, sent: 0, removed: 0 };

  const { data } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", notification.user_id);
  const subscriptions = (data ?? []) as Subscription[];
  const payload: PushPayload = {
    title: notification.title,
    body: notification.body,
    // Internal links only: a notification never opens another site.
    url: notification.link?.startsWith("/") ? notification.link : "/notifications",
    tag: notification.id,
  };

  let sent = 0;
  const gone: string[] = [];
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24, urgency: "high" },
      );
      sent += 1;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      // 404 / 410: the browser dropped this subscription (app uninstalled, permission revoked…).
      if (status === 404 || status === 410) gone.push(subscription.id);
      else console.error("[push] send failed", status ?? error);
    }
  }));
  if (gone.length > 0) await admin.from("push_subscriptions").delete().in("id", gone);
  return { status: "ok" as const, sent, removed: gone.length };
}
