import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { VisitPaymentTracking } from "@/features/housing/presentation/VisitBooking";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Suivi de ma réservation")} · ${t("Mes visites")}` };
}

// Reservation payment sent after a visit: verification progress.
export default async function VisitPaymentPage({ params, searchParams }: PageProps<"/mon-logement/visites/[id]/paiement">) {
  const { id } = await params;
  const { envoye } = await searchParams;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <VisitPaymentTracking id={id} sent={envoye === "1"} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
