import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { NotificationsView } from "@/features/notifications/presentation/NotificationsView";

export const metadata: Metadata = { title: "Notifications" };

// P51 — notification centre.
export default function NotificationsPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Notifications" back="/explore" />
        <NotificationsView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
