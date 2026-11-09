import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { ReceiptText } from "lucide-react";
import { LockedSection } from "@/features/housing/presentation/LockedSection";

export const metadata: Metadata = { title: "Suivi du loyer · Mon logement" };

export default function RentPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Suivi du loyer" />
        <LockedSection title="Disponible après ton emménagement" text="Une fois ton emménagement confirmé, tu pourras consulter ici ton échéancier, tes paiements, ton contrat et tes reçus." cardTitle="Suivi du loyer" cardText="Paiements · Contrat · Reçus" icon={<ReceiptText size={20} />} stats={["Prochain loyer", "Mois payés", "Documents"]} note="Le déverrouillage est automatique après validation du move-in par notre équipe." />
      </main>
      <BottomNav />
    </AppShell>
  );
}
