import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { RentHomeView } from "@/features/rent/presentation/RentHomeView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Mon loyer")} · ${t("Mon logement")}` };
}

// Mon loyer — current month, payment status, delay request, history and documents.
// ?from=emmenagement: back link to the move-in screen; ?suivi=1: opens the month detail (after a submission).
export default async function RentPage({ searchParams }: PageProps<"/mon-logement/loyer">) {
  const query = await searchParams;
  return (
    <AppShell>
      <main className="rent-screen">
        <RentHomeView back={query.from === "emmenagement" ? "move" : "parent"} openDetail={query.suivi === "1"} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
