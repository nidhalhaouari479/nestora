import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { VisitTracking } from "@/features/housing/presentation/VisitTracking";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Visite confirmée")} · AlmaDwell` };
}

// Link of the « Visite confirmée » notification: same screens as the visit tracking.
export default async function VisitPage({ params }: PageProps<"/visites/[id]">) {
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
