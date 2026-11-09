import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { SubHeader } from "@/features/housing/presentation/HousingParts";
import { MyOptions } from "@/features/housing/presentation/MyOptions";

export const metadata: Metadata = { title: "Options 24 h · Mon logement" };

export default function OptionsPage() {
  return (
    <AppShell>
      <main className="mh-screen">
        <SubHeader title="Options 24 h" />
        <MyOptions />
      </main>
      <BottomNav />
    </AppShell>
  );
}
