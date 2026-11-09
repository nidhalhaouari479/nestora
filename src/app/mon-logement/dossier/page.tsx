import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { MyCaseView } from "@/features/housing/presentation/MyCaseView";

export const metadata: Metadata = { title: "Mon dossier · Mon logement" };

export default function CasePage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Mon dossier" />
        <MyCaseView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
