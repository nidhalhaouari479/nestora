import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { WalletView } from "@/features/wallet/presentation/WalletView";

export const metadata: Metadata = { title: "Mon portefeuille" };

// Bottom-bar tab: balance, referral code (fixed, shared with friends) and history of credits.
export default function WalletPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <h1 className="mh-page-title">Wallet</h1>
        <WalletView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
