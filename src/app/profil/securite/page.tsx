import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ProfileSecurity } from "@/features/profile/presentation/ProfilePages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Sécurité du compte") };
}

// Password, phone number and e-mail changes, each confirmed by the password or a code.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <ProfileSecurity />
      </main>
      <BottomNav />
    </AppShell>
  );
}
