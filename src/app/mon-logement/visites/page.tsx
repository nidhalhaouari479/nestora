import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { MyVisits } from "@/features/housing/presentation/MyVisits";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Mes visites")} · ${t("Mon logement")}` };
}

export default async function VisitsPage({ searchParams }: PageProps<"/mon-logement/visites">) {
  const { tab } = await searchParams;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <MyVisits initialTab={tab === "historique" ? "history" : "active"} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
