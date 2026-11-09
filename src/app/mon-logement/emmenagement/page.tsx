import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { KeyRound } from "lucide-react";
import { LockedSection } from "@/features/housing/presentation/LockedSection";

export const metadata: Metadata = { title: "Emménagement · Mon logement" };

export default function MoveInPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Emménagement" />
        <LockedSection title="Disponible après ton contrat" text="Une fois ton contrat signé et ton paiement intégral vérifié, tu retrouveras ici la date d’entrée, la remise des clés et l’état des lieux." cardTitle="Emménagement" cardText="Date d’entrée · Clés · État des lieux" icon={<KeyRound size={20} />} stats={["Date d’entrée", "Clés", "État des lieux"]} note="Cette étape s’ouvre automatiquement quand ton dossier arrive à l’emménagement." />
      </main>
      <BottomNav />
    </AppShell>
  );
}
