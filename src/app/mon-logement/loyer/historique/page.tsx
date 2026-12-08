import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { RentHistoryView } from "@/features/rent/presentation/RentHistoryView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Historique des loyers")} · ${t("Mon loyer")}` };
}

export default function RentHistoryPage() {
  return (
    <AppShell>
      <main className="rent-screen">
        <RentHistoryView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
