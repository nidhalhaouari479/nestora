import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { RentPayView, type PayMode } from "@/features/rent/presentation/RentPayView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Régler mon loyer")} · ${t("Mon loyer")}` };
}

const MODES: PayMode[] = ["bank", "cash", "cash-declare"];

// Régler mon loyer — ?mode=bank | cash | cash-declare.
export default async function RentPayPage({ searchParams }: PageProps<"/mon-logement/loyer/payer">) {
  const mode = (await searchParams).mode;
  return (
    <AppShell>
      <main className="rent-screen">
        <RentPayView mode={MODES.find((item) => item === mode) ?? null} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
