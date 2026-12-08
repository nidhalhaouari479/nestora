import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { MoveOverview } from "@/features/move-in/presentation/MoveOverview";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Emménagement")} · ${t("Mon logement")}` };
}

// Emménagement — the 6-phase journey of the student's rental case (?dossier=<case id> to pick one).
export default async function MoveInPage({ searchParams }: PageProps<"/mon-logement/emmenagement">) {
  const dossier = (await searchParams).dossier;
  return (
    <AppShell>
      <main className="mv-screen">
        <MoveOverview wanted={typeof dossier === "string" ? dossier : null} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
