import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { MyHousingView } from "@/features/housing/presentation/MyHousingView";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mon logement") };
}

// Hub: active rental case, options 24 h, visits, move-in and rent tracking.
export default function MonLogementPage() {
  return (
    <AppShell>
      <main className="hz-screen">
        <MyHousingView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
