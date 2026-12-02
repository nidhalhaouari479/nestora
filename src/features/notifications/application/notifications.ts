"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Same list as public.notification_type (migrations 202611090005, 202611250001, 202611250003). Every notification is created
// by the database; the app only reads them and maps each type to a category, icon and colour.
export type NotificationType =
  | "visit_requested" | "visit_confirmed" | "visit_cancelled" | "visit_completed"
  | "hold_placed" | "hold_final_window" | "hold_expired" | "hold_listing_rented" | "suspension_started"
  | "booking_submitted" | "payment_verified" | "payment_rejected"
  | "case_contract" | "case_move_in" | "case_closed" | "case_cancelled"
  | "password_changed" | "phone_changed" | "email_changed"
  | "wallet_credit" | "verification_approved" | "verification_rejected"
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
  announcement: { category: "nestora", tone: "blue", icon: "megaphone", label: "Nestora" },
};

export const NOTIFICATION_CATEGORIES: { id: NotificationCategory | "all"; label: string }[] = [
  { id: "all", label: "Toutes" },
  { id: "visits", label: "Visites" },
  { id: "holds", label: "Options" },
  { id: "payments", label: "Paiements & dossier" },
  { id: "account", label: "Compte" },
  { id: "nestora", label: "Nestora" },
];

// Unknown type (newer database): shown as a Nestora message.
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

// Badge on the bell: refreshed on focus and every minute.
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
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, refresh);
    };
  }, []);
  return count;
}

// "Aujourd’hui · 10:42", "Hier", "2 oct." (Tunis time).
export function formatWhen(iso: string) {
  const zone = "Africa/Tunis";
  const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(date);
  const date = new Date(iso);
  const now = new Date();
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(date);
  if (day(date) === day(now)) return `Aujourd’hui · ${time}`;
  if (day(date) === day(new Date(now.getTime() - 86_400_000))) return `Hier · ${time}`;
  return new Intl.DateTimeFormat("fr-FR", { timeZone: zone, day: "numeric", month: "short" }).format(date);
}
