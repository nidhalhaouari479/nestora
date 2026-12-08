import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { VisitTracking } from "@/features/housing/presentation/VisitTracking";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Suivi de ma visite")} · ${t("Mon logement")}` };
}

// Pending request, two proposed slots, confirmed appointment, or outcome of a past visit.
export default async function VisitTrackingPage({ params }: PageProps<"/mon-logement/visites/[id]">) {
  const { id } = await params;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <VisitTracking id={id} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
