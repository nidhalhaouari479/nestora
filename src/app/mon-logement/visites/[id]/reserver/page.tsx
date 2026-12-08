import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { VisitBooking } from "@/features/housing/presentation/VisitBooking";
import { getT } from "@/shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Prêt à réserver ce logement ?")} · ${t("Mes visites")}` };
}

// Booking after a completed visit: next steps, then the reservation payment form.
export default async function VisitBookingPage({ params }: PageProps<"/mon-logement/visites/[id]/reserver">) {
  const { id } = await params;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <VisitBooking id={id} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
