import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { VisitTracking } from "@/features/housing/presentation/VisitTracking";

export const metadata: Metadata = { title: "Suivi de la visite · Mon logement" };

export default async function VisitTrackingPage({ params }: PageProps<"/mon-logement/visites/[id]">) {
  const { id } = await params;
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Suivi de la visite" back="/mon-logement/visites" />
        <VisitTracking id={id} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
