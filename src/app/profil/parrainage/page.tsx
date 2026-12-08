import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileReferral } from "@/features/profile/presentation/ProfilePages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Parrainer et gagner") };
}

// Referral programme: personal code (wallet), copy and share.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileReferral />
      </main>
      <BottomNav />
    </AppShell>
  );
}
