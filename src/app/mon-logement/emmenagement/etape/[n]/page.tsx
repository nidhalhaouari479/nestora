import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { PhaseDetail } from "@/features/move-in/presentation/PhaseDetail";

export async function generateMetadata({ params }: PageProps<"/mon-logement/emmenagement/etape/[n]">): Promise<Metadata> {
  const t = await getT();
  const { n } = await params;
  return { title: `${t("Étape {n} sur 6", { n })} · ${t("Emménagement")}` };
}

// Detail of one phase of the move-in journey (1–6).
export default async function MoveInPhasePage({ params, searchParams }: PageProps<"/mon-logement/emmenagement/etape/[n]">) {
  const { n } = await params;
  const phase = Number(n);
  if (!Number.isInteger(phase) || phase < 1 || phase > 6) notFound();
  const dossier = (await searchParams).dossier;
  return (
    <AppShell>
      <main className="mv-screen">
        <PhaseDetail phase={phase} wanted={typeof dossier === "string" ? dossier : null} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
