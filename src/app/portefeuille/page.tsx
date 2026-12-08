import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { WalletView } from "@/features/wallet/presentation/WalletView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Wallet") };
}

// Bottom-bar tab: balance, referral code and latest activity.
export default function Page() {
  return (
    <AppShell>
      <main className="profile-screen">
        <WalletView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
