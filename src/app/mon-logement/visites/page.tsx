import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { MyVisits } from "@/features/housing/presentation/MyVisits";

export const metadata: Metadata = { title: "Mes visites · Mon logement" };

export default function VisitsPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Mes visites" />
        <MyVisits />
      </main>
      <BottomNav />
    </AppShell>
  );
}
