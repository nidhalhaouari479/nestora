import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileVerification } from "@/features/verification/presentation/ProfileVerification";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Ma vérification") };
}

// Identity (required to visit or rent), phone, e-mail, student proof and optional photo; documents checked by the team.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileVerification />
      </main>
      <BottomNav />
    </AppShell>
  );
}
