import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { BalancePayment } from "@/features/move-in/presentation/BalancePayment";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Paiement du solde")} · ${t("Emménagement")}` };
}

// Step 3 — balance of the first month (bank transfer proof).
export default async function BalancePage({ searchParams }: PageProps<"/mon-logement/emmenagement/solde">) {
  const dossier = (await searchParams).dossier;
  return (
    <AppShell>
      <main className="mv-screen">
        <BalancePayment wanted={typeof dossier === "string" ? dossier : null} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
