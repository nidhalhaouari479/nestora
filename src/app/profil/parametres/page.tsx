import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { ProfileSettings } from "@/features/profile/presentation/ProfileSettings";

export const metadata: Metadata = { title: "Paramètres du compte" };

// Name, phone, gender, contact channel, faculty and password. The e-mail cannot be changed.
export default function ProfileSettingsPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Paramètres du compte" back="/profil" />
        <ProfileSettings />
      </main>
      <BottomNav />
    </AppShell>
  );
}
