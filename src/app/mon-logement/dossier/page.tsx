import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { MyCaseView } from "@/features/housing/presentation/MyCaseView";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Mon dossier")} · ${t("Mon logement")}` };
}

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
