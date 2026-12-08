import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { MyOptions } from "@/features/housing/presentation/MyOptions";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Options 24 h")} · ${t("Mon logement")}` };
}

export default function OptionsPage() {
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <MyOptions />
      </main>
      <BottomNav />
    </AppShell>
  );
}
