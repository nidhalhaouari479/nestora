import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { ProfileView } from "@/features/profile/presentation/ProfileView";

export const metadata: Metadata = { title: "Profil" };

// P54 — account, activity (free visits, options, visits) and settings.
export default function ProfilPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <h1 className="mh-page-title">Profil</h1>
        <ProfileView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
