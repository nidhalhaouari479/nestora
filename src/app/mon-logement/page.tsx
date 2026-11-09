import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { MyHousingView } from "@/features/housing/presentation/MyHousingView";

export const metadata: Metadata = { title: "Mon logement" };

// M01 / M02 — hub: active case, options 24 h, visits, move-in and rent tracking.
export default function MonLogementPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <h1 className="mh-page-title">Mon logement</h1>
        <MyHousingView />
      </main>
      <BottomNav />
    </AppShell>
  );
}
