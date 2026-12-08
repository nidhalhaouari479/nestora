import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileInfo } from "@/features/profile/presentation/ProfileInfo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mes informations") };
}

// Identity, contact details and studies; name changes are reviewed once the identity is sent.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileInfo />
      </main>
      <BottomNav />
    </AppShell>
  );
}
