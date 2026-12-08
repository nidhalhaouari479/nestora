import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileView } from "@/features/profile/presentation/ProfileView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Profil") };
}

// P54 — Profil V4: identity card, verification, active rental files, account menus.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
