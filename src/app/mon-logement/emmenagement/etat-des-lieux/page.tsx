import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { ConditionReport } from "@/features/move-in/presentation/ConditionReport";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("État des lieux")} · ${t("Emménagement")}` };
}

// Condition report + inventory recorded at the move-in appointment.
export default async function ConditionPage({ searchParams }: PageProps<"/mon-logement/emmenagement/etat-des-lieux">) {
  const dossier = (await searchParams).dossier;
  return (
    <AppShell>
      <main className="mv-screen">
        <ConditionReport wanted={typeof dossier === "string" ? dossier : null} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
