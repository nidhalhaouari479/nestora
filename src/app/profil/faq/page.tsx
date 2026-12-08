import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileFaq } from "@/features/profile/presentation/ProfilePages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("FAQ — Questions fréquentes") };
}

// Frequently asked questions (French, English, Arabic).
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileFaq />
      </main>
      <BottomNav />
    </AppShell>
  );
}
