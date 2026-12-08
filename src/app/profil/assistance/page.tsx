import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileSupport } from "@/features/profile/presentation/ProfilePages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Contacter l’assistance") };
}

// Support by e-mail, message prepared in the app.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileSupport />
      </main>
      <BottomNav />
    </AppShell>
  );
}
