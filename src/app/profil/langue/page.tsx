import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileLanguage } from "@/features/profile/presentation/ProfilePages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Langue de l’application") };
}

// Français / English / العربية (cookie almadwell_locale; Arabic switches the app to RTL).
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileLanguage />
      </main>
      <BottomNav />
    </AppShell>
  );
}
