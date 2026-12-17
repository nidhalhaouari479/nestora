"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Same list as public.notification_type (migrations 202611090005, 202611250001, 202611250003, 202612080020, 202612080040). Every notification is created
// by the database; the app only reads them and maps each type to a category, icon and colour.
export type NotificationType =
  | "visit_requested" | "visit_confirmed" | "visit_cancelled" | "visit_completed" | "visit_alternatives"
  | "hold_placed" | "hold_final_window" | "hold_expired" | "hold_listing_rented" | "suspension_started"
  | "booking_submitted" | "payment_verified" | "payment_rejected"
  | "case_contract" | "case_move_in" | "case_closed" | "case_cancelled"
  | "password_changed" | "phone_changed" | "email_changed"
  | "wallet_credit" | "verification_approved" | "verification_rejected"
  | "rent_cash_ready" | "rent_submitted" | "rent_validated" | "rent_correction" | "rent_collector_declared"
  | "rent_delay_requested" | "rent_delay_granted" | "rent_delay_refused" | "rent_month_opened"
  | "announcement";

export type NotificationCategory = "visits" | "holds" | "payments" | "account" | "nestora";
export type NotificationTone = "teal" | "sand" | "blue" | "alert" | "neutral";
export type NotificationIcon = "calendar" | "calendar-check" | "calendar-x" | "clock" | "alarm" | "ban" | "home" | "wallet"
  | "badge-check" | "x-circle" | "file" | "key" | "flag" | "lock" | "phone" | "mail" | "megaphone";

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  ref_id: string | null;
  read_at: string | null;
  created_at: string;
};

export const NOTIFICATION_TYPES: Record<NotificationType, { category: NotificationCategory; tone: NotificationTone; icon: NotificationIcon; label: string }> = {
  visit_requested: { category: "visits", tone: "blue", icon: "calendar", label: "Demande de visite" },
  visit_confirmed: { category: "visits", tone: "teal", icon: "calendar-check", label: "Visite confirmée" },
  visit_cancelled: { category: "visits", tone: "neutral", icon: "calendar-x", label: "Visite annulée" },
  visit_completed: { category: "visits", tone: "teal", icon: "flag", label: "Visite effectuée" },
  visit_alternatives: { category: "visits", tone: "sand", icon: "calendar", label: "Autres créneaux proposés" },
  hold_placed: { category: "holds", tone: "sand", icon: "clock", label: "Option activée" },
  hold_final_window: { category: "holds", tone: "alert", icon: "alarm", label: "Option bientôt expirée" },
  hold_expired: { category: "holds", tone: "alert", icon: "clock", label: "Option expirée" },
  hold_listing_rented: { category: "holds", tone: "neutral", icon: "home", label: "Logement loué" },
  suspension_started: { category: "holds", tone: "alert", icon: "ban", label: "Suspension" },
  booking_submitted: { category: "payments", tone: "blue", icon: "wallet", label: "Instant Booking" },
  payment_verified: { category: "payments", tone: "teal", icon: "badge-check", label: "Paiement vérifié" },
  payment_rejected: { category: "payments", tone: "alert", icon: "x-circle", label: "Paiement refusé" },
  case_contract: { category: "payments", tone: "blue", icon: "file", label: "Contrat" },
  case_move_in: { category: "payments", tone: "teal", icon: "key", label: "Emménagement" },
  case_closed: { category: "payments", tone: "neutral", icon: "flag", label: "Dossier terminé" },
  case_cancelled: { category: "payments", tone: "neutral", icon: "x-circle", label: "Dossier annulé" },
  password_changed: { category: "account", tone: "sand", icon: "lock", label: "Sécurité" },
  phone_changed: { category: "account", tone: "sand", icon: "phone", label: "Téléphone" },
  email_changed: { category: "account", tone: "sand", icon: "mail", label: "E-mail" },
  wallet_credit: { category: "payments", tone: "teal", icon: "wallet", label: "Portefeuille" },
  verification_approved: { category: "account", tone: "teal", icon: "badge-check", label: "Vérification" },
  verification_rejected: { category: "account", tone: "alert", icon: "x-circle", label: "Vérification refusée" },
  // Rent (migration 202612080040), all linked to /mon-logement/loyer.
  rent_month_opened: { category: "payments", tone: "blue", icon: "calendar", label: "Nouveau mois de loyer" },
  rent_cash_ready: { category: "payments", tone: "sand", icon: "wallet", label: "Loyer prêt à remettre" },
  rent_collector_declared: { category: "payments", tone: "blue", icon: "wallet", label: "Remise du loyer déclarée" },
  rent_submitted: { category: "payments", tone: "blue", icon: "file", label: "Loyer transmis" },
  rent_validated: { category: "payments", tone: "teal", icon: "badge-check", label: "Loyer validé" },
  rent_correction: { category: "payments", tone: "alert", icon: "x-circle", label: "Correction du loyer" },
  rent_delay_requested: { category: "payments", tone: "sand", icon: "clock", label: "Délai de paiement demandé" },
  rent_delay_granted: { category: "payments", tone: "teal", icon: "calendar-check", label: "Délai de paiement accordé" },
  rent_delay_refused: { category: "payments", tone: "alert", icon: "calendar-x", label: "Délai de paiement refusé" },
  announcement: { category: "nestora", tone: "blue", icon: "megaphone", label: "AlmaDwell" },
};

export const NOTIFICATION_CATEGORIES: { id: NotificationCategory | "all"; label: string }[] = [
  { id: "all", label: "Toutes" },
  { id: "visits", label: "Visites" },
  { id: "holds", label: "Options" },
  { id: "payments", label: "Paiements, loyer & dossier" },
  { id: "account", label: "Compte" },
  { id: "nestora", label: "AlmaDwell" },
];

// Unknown type (newer database): shown as a AlmaDwell message.
export function typeInfo(type: string) {
  return NOTIFICATION_TYPES[type as NotificationType] ?? NOTIFICATION_TYPES.announcement;
}

// null = not signed in.
export async function loadNotifications(limit = 60): Promise<{ unread: number; items: AppNotification[] } | null> {
  const supabase = getSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.rpc("student_notifications", { p_limit: limit } as never);
  if (error) throw new Error(error.message);
  return data as { unread: number; items: AppNotification[] };
}

export const NOTIFICATIONS_READ_EVENT = "nestora:notifications-read";

// ids omitted = everything.
export async function markNotificationsRead(ids?: string[]) {
  const { error } = await getSupabaseBrowserClient().rpc("student_mark_notifications_read", { p_ids: ids ?? null } as never);
  if (error) throw new Error(error.message);
  window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
}

// Calls back when the service worker shows a push (message PUSH_RECEIVED from public/sw.js).
export function onPushReceived(callback: () => void) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => undefined;
  const listener = (event: MessageEvent) => { if (event.data?.type === "PUSH_RECEIVED") callback(); };
  navigator.serviceWorker.addEventListener("message", listener);
  return () => navigator.serviceWorker.removeEventListener("message", listener);
}

// Badge on the bell: refreshed on focus, every minute and as soon as a push arrives.
export function useUnreadNotifications() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    async function refresh() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const { data, error } = await supabase.rpc("student_unread_notifications");
        if (alive && !error && typeof data === "number") setCount(data);
      } catch {
        // No badge when offline.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(NOTIFICATIONS_READ_EVENT, refresh);
    const stopPush = onPushReceived(refresh);
    return () => {
      alive = false;
      stopPush();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, refresh);
    };
  }, []);
  return count;
}

// True when the notification was created today (Tunis time): splits the list into "Aujourd’hui" / "Plus tôt".
export function isToday(iso: string, now = new Date()) {
  const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" }).format(date);
  return day(new Date(iso)) === day(now);
}

// "Aujourd’hui · 10:42", "Hier", "2 oct." (Tunis time).
export function formatWhen(iso: string, t: (fr: string, vars?: Record<string, string | number>) => string = (fr, vars) => fr.replace(/\{(\w+)\}/g, (_, key: string) => String(vars?.[key] ?? ""))) {
  const zone = "Africa/Tunis";
  const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(date);
  const date = new Date(iso);
  const now = new Date();
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(date);
  if (day(date) === day(now)) return t("Aujourd’hui · {time}", { time });
  if (day(date) === day(new Date(now.getTime() - 86_400_000))) return t("Hier · {time}", { time });
  return new Intl.DateTimeFormat("fr-FR", { timeZone: zone, day: "numeric", month: "short" }).format(date);
}
