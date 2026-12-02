import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { VerificationView } from "@/features/verification/presentation/VerificationView";

export const metadata: Metadata = { title: "Vérification du profil" };

// Identity (required to visit or rent), phone, faculty and profile photo; documents checked by the team.
export default function VerificationPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Vérification du profil" back="/profil" />
        <VerificationView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
