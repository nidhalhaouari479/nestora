import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileNotifications } from "@/features/profile/presentation/ProfilePages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Notifications") };
}

// Notification preferences of the student (migration 202612080050).
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileNotifications />
      </main>
      <BottomNav />
    </AppShell>
  );
}
