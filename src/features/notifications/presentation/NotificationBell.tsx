"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { useUnreadNotifications } from "../application/notifications";

// Bell of the home header: opens the notification centre, badge = unread notifications.
export function NotificationBell() {
  const t = useT();
  const unread = useUnreadNotifications();
  return (
    <Link href="/notifications" className="bell-button" aria-label={unread ? t(unread > 1 ? "Notifications, {n} non lues" : "Notifications, {n} non lue", { n: unread }) : t("Notifications")}>
      <Bell size={19} aria-hidden="true" />
      {unread > 0 && <span className="bell-badge" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}
