import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { NotificationsView } from "@/features/notifications/presentation/NotificationsView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Notifications") };
}

// P51 — notification centre (preferences: /profil/notifications).
export default function NotificationsPage() {
  return (
    <AppShell>
      <main className="profile-screen">
        <NotificationsView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
